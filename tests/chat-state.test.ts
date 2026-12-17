import { describe, expect, test } from "vitest"
import { failure } from "@lib/failure"
import type { ReadFailure } from "@api/read-chat"
import { chatInputOf } from "@desk/copilot/use-copilot"
import { catalog } from "@server/catalog"
import { type ChatFailure, type ChatInput, type ChatState, type Turn, EMPTY_CHAT, canRetry, chatStep, contextOf, failureMessage, isBusy, turnsOf } from "@domain/chat"
import type { Evidence } from "@domain/citations"
import type { Scope } from "@domain/view"

const last = (state: ChatState): Turn | undefined => turnsOf(state).at(-1)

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
]
const germany: Scope = { place: { type: "market", id: "de" }, product: null, period: "2026-03" }
const portfolio: Scope = { place: { type: "portfolio" }, product: null, period: "2026-05" }
const asked = chatStep(EMPTY_CHAT, { type: "ask", run: 1, question: "Why?", askedFrom: germany })
const writing = chatStep(asked, { type: "token", run: 1, value: "Because " })

describe("chatStep", () => {
  test("ask starts a streaming turn with empty text, which is the thinking state", () => {
    expect(last(asked)).toEqual({
      status: "streaming",
      run: 1,
      question: "Why?",
      askedFrom: germany,
      text: "",
    })
    expect(isBusy(asked)).toBe(true)
    expect(isBusy(EMPTY_CHAT)).toBe(false)
  })

  test("ask while streaming stops the earlier run with its text and scope and starts the new one", () => {
    const next = chatStep(writing, { type: "ask", run: 2, question: "And?", askedFrom: portfolio })
    expect(turnsOf(next)).toEqual([
      { status: "stopped", run: 1, question: "Why?", askedFrom: germany, text: "Because " },
      { status: "streaming", run: 2, question: "And?", askedFrom: portfolio, text: "" },
    ])
  })

  test("tokens append to the active run", () => {
    const next = chatStep(writing, {
      type: "token",
      run: 1,
      value: "it dipped.",
    })
    expect(next.active?.text).toBe("Because it dipped.")
    expect(writing.active?.text).toBe("Because ")
  })

  test.each(["normal", "low_confidence"] as const)("done %s answers with evidence and confidence", (kind) => {
    const input = chatInputOf(
      {
        type: "done",
        kind,
        citations: [{ marketId: "de", period: "2026-03" }],
        confidence: "medium",
      },
      1,
      catalog
    )
    const next = chatStep(writing, input)
    expect(next.history).toEqual([
      {
        status: "answered",
        run: 1,
        question: "Why?",
        askedFrom: germany,
        text: "Because ",
        answer: { kind, evidence, confidence: "medium" },
      },
    ])
    expect(next.active).toBeNull()
    expect(isBusy(next)).toBe(false)
  })

  test("done abstain is a refusal without evidence", () => {
    const input = chatInputOf(
      {
        type: "done",
        kind: "abstain",
        citations: [{ marketId: "de" }],
        confidence: "low",
      },
      1,
      catalog
    )
    expect(input).toEqual({
      type: "answered",
      run: 1,
      answer: { kind: "abstain" },
    })
    expect(last(chatStep(writing, input))).toMatchObject({
      status: "answered",
      answer: { kind: "abstain" },
    })
  })

  test("done with kind error fails the turn as answer_failed", () => {
    const input = chatInputOf({ type: "done", kind: "error", citations: [], confidence: "low" }, 1, catalog)
    expect(last(chatStep(writing, input))).toEqual({
      status: "failed",
      run: 1,
      question: "Why?",
      askedFrom: germany,
      text: "Because ",
      failure: failure("answer_failed"),
    })
  })

  test("the error event fails the turn with the server message", () => {
    const input = chatInputOf({ type: "error", message: "timed out" }, 1, catalog)
    expect(last(chatStep(asked, input))).toMatchObject({
      status: "failed",
      failure: { type: "server", message: "timed out" },
    })
  })

  test("the reader ending without done is cut_off", () => {
    expect(last(chatStep(writing, { type: "ended", run: 1 }))).toMatchObject({
      status: "failed",
      text: "Because ",
      failure: { type: "cut_off" },
    })
  })

  test("the reader ending with a failure keeps that failure", () => {
    const reason: ReadFailure = failure("rejected", { status: 400 })
    expect(last(chatStep(asked, { type: "failed", run: 1, failure: reason }))).toMatchObject({ status: "failed", failure: reason })
  })

  describe("run identity", () => {
    const retry = chatStep(writing, { type: "ask", run: 2, question: "Why?", askedFrom: germany })
    const stopped = chatStep(writing, { type: "stop", run: 1 })
    const answered = chatStep(writing, {
      type: "answered",
      run: 1,
      answer: { kind: "normal", evidence, confidence: "high" },
    })
    const stale: ChatInput[] = [
      { type: "token", run: 1, value: "late" },
      { type: "answered", run: 1, answer: { kind: "abstain" } },
      { type: "failed", run: 1, failure: failure("answer_failed") },
      { type: "failed", run: 1, failure: failure("network") },
      { type: "ended", run: 1 },
      { type: "stop", run: 1 },
    ]

    test.each<[string, ChatState]>([
      ["retrying the same question", retry],
      ["stopped", stopped],
      ["answered", answered],
    ])("ignores events from run 1 when %s", (_, state) => {
      for (const input of stale) {
        expect(chatStep(state, input), input.type).toBe(state)
      }
    })

    test("accepts tokens for the new run of the same question", () => {
      const token = chatInputOf({ type: "token", value: "new" }, 2, catalog)
      expect(chatStep(retry, token).active?.text).toBe("new")
    })
  })

  test("reset clears both history and the active turn", () => {
    const second = chatStep(writing, { type: "ask", run: 2, question: "And?", askedFrom: portfolio })
    const reset = chatStep(second, { type: "reset" })
    expect(reset).toBe(EMPTY_CHAT)
    expect(turnsOf(reset)).toEqual([])
  })
})

describe("contextOf", () => {
  test.each<[string, Scope, ReturnType<typeof contextOf>]>([
    ["a market and month", germany, { marketId: "de", period: "2026-03" }],
    ["a region and product", { place: { type: "region", id: "eu" }, product: "calyx", period: "2025-07" }, { regionId: "eu", productId: "calyx", period: "2025-07" }],
    ["the portfolio", portfolio, { period: "2026-05" }],
  ])("names %s and omits the rest from the request", (_, scope, context) => {
    expect(JSON.parse(JSON.stringify(contextOf(scope)))).toEqual(context)
  })
})

describe("failures", () => {
  test.each<[ChatFailure, boolean]>([
    [failure("malformed"), false],
    [failure("network"), true],
  ])("%j has a message and retry is %s", (reason, retryable) => {
    expect(failureMessage(reason)).not.toBe("")
    expect(canRetry(reason)).toBe(retryable)
  })
})
