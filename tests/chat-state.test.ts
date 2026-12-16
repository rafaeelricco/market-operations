import { describe, expect, test } from "vitest";
import { failure } from "@lib/error";
import type { ReadFailure } from "@api/read-chat";
import { chatInputOf } from "@desk/use-copilot";
import { catalog } from "@server/catalog";
import {
  type ChatFailure,
  type ChatInput,
  type ChatState,
  type Turn,
  EMPTY_CHAT,
  canRetry,
  chatStep,
  failureMessage,
  isBusy,
  turnsOf,
} from "@domain/chat";
import type { Evidence } from "@domain/citations";

const last = (state: ChatState): Turn | undefined => turnsOf(state).at(-1);

const evidence: Evidence[] = [
  {
    type: "resolved",
    index: 1,
    label: "Germany · Mar 2026",
    scope: {
      place: { type: "market", id: "de" },
      product: null,
      period: "2026-03",
    },
  },
];
const asked = chatStep(EMPTY_CHAT, { type: "ask", run: 1, question: "Why?" });
const writing = chatStep(asked, { type: "token", run: 1, value: "Because " });

describe("chatStep", () => {
  test("ask starts a streaming turn with empty text, which is the thinking state", () => {
    expect(last(asked)).toEqual({
      status: "streaming",
      run: 1,
      question: "Why?",
      text: "",
    });
    expect(isBusy(asked)).toBe(true);
    expect(isBusy(EMPTY_CHAT)).toBe(false);
  });

  test("ask while streaming stops the earlier run with its text and starts the new one", () => {
    const next = chatStep(writing, { type: "ask", run: 2, question: "And?" });
    expect(turnsOf(next)).toEqual([
      { status: "stopped", run: 1, question: "Why?", text: "Because " },
      { status: "streaming", run: 2, question: "And?", text: "" },
    ]);
  });

  test("a token updates the active turn without copying past answers", () => {
    const answered = chatStep(writing, {
      type: "answered",
      run: 1,
      answer: { kind: "abstain" },
    });
    const next = chatStep(answered, { type: "ask", run: 2, question: "And?" });
    const updated = chatStep(next, { type: "token", run: 2, value: "Hi " });
    expect(updated.active?.text).toBe("Hi ");
    expect(updated.history).toBe(answered.history);
    expect(turnsOf(updated).map((turn) => turn.status)).toEqual([
      "answered",
      "streaming",
    ]);
  });

  test("tokens append to the active run", () => {
    const next = chatStep(writing, {
      type: "token",
      run: 1,
      value: "it dipped.",
    });
    expect(next.active?.text).toBe("Because it dipped.");
    expect(writing.active?.text).toBe("Because ");
  });

  test.each(["normal", "low_confidence"] as const)(
    "done %s answers with evidence and confidence",
    (kind) => {
      const input = chatInputOf(
        {
          type: "done",
          kind,
          citations: [{ marketId: "de", period: "2026-03" }],
          confidence: "medium",
        },
        1,
        catalog,
      );
      const next = chatStep(writing, input);
      expect(next.history).toEqual([
        {
          status: "answered",
          run: 1,
          question: "Why?",
          text: "Because ",
          answer: { kind, evidence, confidence: "medium" },
        },
      ]);
      expect(next.active).toBeNull();
      expect(isBusy(next)).toBe(false);
    },
  );

  test("done abstain is a refusal without evidence", () => {
    const input = chatInputOf(
      {
        type: "done",
        kind: "abstain",
        citations: [{ marketId: "de" }],
        confidence: "low",
      },
      1,
      catalog,
    );
    expect(input).toEqual({
      type: "answered",
      run: 1,
      answer: { kind: "abstain" },
    });
    expect(last(chatStep(writing, input))).toMatchObject({
      status: "answered",
      answer: { kind: "abstain" },
    });
  });

  test("done with kind error fails the turn as answer_failed", () => {
    const input = chatInputOf(
      { type: "done", kind: "error", citations: [], confidence: "low" },
      1,
      catalog,
    );
    expect(last(chatStep(writing, input))).toEqual({
      status: "failed",
      run: 1,
      question: "Why?",
      text: "Because ",
      failure: failure("answer_failed"),
    });
  });

  test("the error event fails the turn with the server message", () => {
    const input = chatInputOf(
      { type: "error", message: "timed out" },
      1,
      catalog,
    );
    expect(last(chatStep(asked, input))).toMatchObject({
      status: "failed",
      failure: { type: "server", message: "timed out" },
    });
  });

  test("the reader ending without done is cut_off", () => {
    expect(
      last(chatStep(writing, { type: "ended", run: 1, failure: null })),
    ).toMatchObject({
      status: "failed",
      text: "Because ",
      failure: { type: "cut_off" },
    });
  });

  test("the reader ending with a failure keeps that failure", () => {
    const reason: ReadFailure = failure("rejected", { status: 400 });
    expect(
      last(chatStep(asked, { type: "ended", run: 1, failure: reason })),
    ).toMatchObject({ status: "failed", failure: reason });
  });

  test("stop keeps the text", () => {
    expect(last(chatStep(writing, { type: "stop", run: 1 }))).toEqual({
      status: "stopped",
      run: 1,
      question: "Why?",
      text: "Because ",
    });
  });

  describe("run identity", () => {
    const retry = chatStep(writing, { type: "ask", run: 2, question: "Why?" });
    const stopped = chatStep(writing, { type: "stop", run: 1 });
    const answered = chatStep(writing, {
      type: "answered",
      run: 1,
      answer: { kind: "normal", evidence, confidence: "high" },
    });
    const failed = chatStep(writing, { type: "ended", run: 1, failure: null });
    const stale: ChatInput[] = [
      { type: "token", run: 1, value: "late" },
      { type: "answered", run: 1, answer: { kind: "abstain" } },
      { type: "failed", run: 1, failure: failure("answer_failed") },
      { type: "ended", run: 1, failure: null },
      { type: "stop", run: 1 },
    ];

    test.each<[string, ChatState]>([
      ["empty", EMPTY_CHAT],
      ["retrying the same question", retry],
      ["stopped", stopped],
      ["answered", answered],
      ["failed", failed],
    ])("ignores events from run 1 when %s", (_, state) => {
      for (const input of stale) {
        expect(chatStep(state, input), input.type).toBe(state);
      }
    });

    test("accepts tokens for the new run of the same question", () => {
      const token = chatInputOf({ type: "token", value: "new" }, 2, catalog);
      expect(chatStep(retry, token).active?.text).toBe("new");
    });
  });

  test("reset clears both history and the active turn", () => {
    const second = chatStep(writing, { type: "ask", run: 2, question: "And?" });
    const reset = chatStep(second, { type: "reset" });
    expect(reset).toBe(EMPTY_CHAT);
    expect(turnsOf(reset)).toEqual([]);
  });
});

describe("failures", () => {
  const serverError = failure("server", { message: "Model timed out" });

  test.each<[ChatFailure, boolean]>([
    [failure("rejected", { status: 400 }), false],
    [serverError, true],
    [failure("answer_failed"), false],
    [failure("malformed"), false],
    [failure("cut_off"), true],
    [failure("network"), true],
  ])("%j has a message and retry is %s", (reason, retryable) => {
    expect(failureMessage(reason)).not.toBe("");
    expect(canRetry(reason)).toBe(retryable);
  });

  test("shows the server message as given", () => {
    expect(failureMessage(serverError)).toBe("Model timed out");
  });
});
