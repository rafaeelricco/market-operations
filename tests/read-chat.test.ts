import { setImmediate } from "node:timers/promises";
import { describe, expect, test, vi } from "vitest";
import { failure } from "@lib/error";
import { readChat } from "@api/read-chat";
import { POST } from "@/app/api/chat/route";
import { fixtureById } from "@/tests/chat-fixtures";
import type { ChatEvent } from "@api/chat";

const route: typeof fetch = async (_input, init) =>
  POST(new Request("http://localhost/api/chat", init));

const bodyOf = (chunks: Uint8Array[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(chunk));
      controller.close();
    },
  });

const encode = (text: string) => new TextEncoder().encode(text);
const frame = (event: ChatEvent) => `data: ${JSON.stringify(event)}\n\n`;

const read = (question: string, post: typeof fetch) => {
  const events: ChatEvent[] = [];
  const outcome = readChat(question, post, (event) =>
    events.push(event),
  ).promise((reason) => reason);
  return { events, outcome };
};

const textOf = (events: ChatEvent[]) =>
  events.map((event) => (event.type === "token" ? event.value : "")).join("");

describe("readChat", () => {
  test("streams the Germany answer as tokens, then done", async () => {
    const { events, outcome } = read(
      "Why did Germany's revenue dip in March 2026?",
      route,
    );
    await expect(outcome).resolves.toBeUndefined();
    expect(events.at(-1)).toMatchObject({ type: "done", kind: "normal" });
    expect(textOf(events)).toBe(fixtureById("germany-dip").answer.text);
  }, 10_000);

  test("delivers the error event and resolves", async () => {
    const { events, outcome } = read("force error", route);
    await expect(outcome).resolves.toBeUndefined();
    expect(events).toEqual([
      {
        type: "error",
        message: expect.stringContaining("Simulated upstream failure"),
      },
    ]);
  });

  test("rejects a blank question as rejected 400", async () => {
    const { events, outcome } = read("  ", route);
    await expect(outcome).rejects.toEqual(failure("rejected", { status: 400 }));
    expect(events).toEqual([]);
  });

  test("a failed fetch is a network failure", async () => {
    const { outcome } = read("Why?", async () =>
      Promise.reject(new TypeError("offline")),
    );
    await expect(outcome).rejects.toEqual(failure("network"));
  });

  test("a rejected response discards its unused body", async () => {
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>({ cancel });
    const { outcome } = read(
      "Why?",
      async () => new Response(body, { status: 503 }),
    );
    await expect(outcome).rejects.toEqual(failure("rejected", { status: 503 }));
    expect(cancel).toHaveBeenCalledOnce();
    expect(body.locked).toBe(false);
  });

  test("a response without a body preserves the HTTP status", async () => {
    const { outcome } = read(
      "Why?",
      async () => new Response(null, { status: 204 }),
    );
    await expect(outcome).rejects.toEqual(failure("rejected", { status: 204 }));
  });

  test("a locked body fails without disturbing its owner", async () => {
    const body = bodyOf([]);
    const response = new Response(body);
    const owner = body.getReader();
    try {
      const { outcome } = read("Why?", async () => response);
      await expect(outcome).rejects.toEqual(failure("network"));
      expect(body.locked).toBe(true);
    } finally {
      owner.releaseLock();
    }
  });

  test("a failed read releases the reader and reports a network failure", async () => {
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error("connection dropped"));
      },
    });
    const { outcome } = read("Why?", async () => new Response(body));
    await expect(outcome).rejects.toEqual(failure("network"));
    expect(body.locked).toBe(false);
  });

  test("joins a frame split across chunks, even inside a character", async () => {
    const token: ChatEvent = { type: "token", value: "Germany’s " };
    const done: ChatEvent = {
      type: "done",
      kind: "abstain",
      citations: [],
      confidence: "low",
    };
    const bytes = encode(frame(token) + frame(done));
    const body = bodyOf(Array.from(bytes, (byte) => Uint8Array.of(byte)));
    const { events, outcome } = read("Why?", async () => new Response(body));
    await expect(outcome).resolves.toBeUndefined();
    expect(body.locked).toBe(false);
    expect(events).toEqual([token, done]);
  });

  test.each([
    ["invalid JSON", "data: {nope}\n\n"],
    ["an unknown event", 'data: {"type":"ping"}\n\n'],
    ["a missing prefix", '{"type":"token","value":"x"}\n\n'],
  ])("stops at the first malformed frame: %s", async (_, bad) => {
    const text =
      frame({ type: "token", value: "Hi " }) +
      bad +
      frame({ type: "token", value: "after" });
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encode(text));
      },
      cancel,
    });
    const { events, outcome } = read("Why?", async () => new Response(body));
    await expect(outcome).rejects.toEqual(failure("malformed"));
    expect(events).toEqual([{ type: "token", value: "Hi " }]);
    expect(cancel).toHaveBeenCalledOnce();
    expect(body.locked).toBe(false);
  });

  test("delivers complete tokens and resolves when the stream ends mid-frame", async () => {
    const body = bodyOf([
      encode(frame({ type: "token", value: "Half" }) + 'data: {"type":"do'),
    ]);
    const { events, outcome } = read("Why?", async () => new Response(body));
    await expect(outcome).resolves.toBeUndefined();
    expect(events).toEqual([{ type: "token", value: "Half" }]);
    expect(body.locked).toBe(false);
  });

  test("cancelling before headers discards a late body without reading it", async () => {
    const headers = Promise.withResolvers<Response>();
    const post = vi.fn<typeof fetch>(() => headers.promise);
    const pull = vi.fn();
    const cancelBody = vi.fn();
    const body = new ReadableStream<Uint8Array>(
      { pull, cancel: cancelBody },
      { highWaterMark: 0 },
    );
    const onEvent = vi.fn();
    const settle = vi.fn();
    const cancel = readChat("Why?", post, onEvent).fork(settle, settle);
    cancel();
    expect(post.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    headers.resolve(new Response(body));
    await setImmediate();
    expect(cancelBody).toHaveBeenCalledOnce();
    expect(pull).not.toHaveBeenCalled();
    expect(body.locked).toBe(false);
    expect(onEvent).not.toHaveBeenCalled();
    expect(settle).not.toHaveBeenCalled();
  });

  test("cancelling a pending read releases its lock without settlement", async () => {
    const pending = Promise.withResolvers<void>();
    const cancelBody = vi.fn();
    const body = new ReadableStream<Uint8Array>(
      { pull: () => pending.resolve(), cancel: cancelBody },
      { highWaterMark: 0 },
    );
    const onEvent = vi.fn();
    const settle = vi.fn();
    const cancel = readChat(
      "Why?",
      async () => new Response(body),
      onEvent,
    ).fork(settle, settle);
    await pending.promise;
    expect(body.locked).toBe(true);
    cancel();
    await setImmediate();
    expect(cancelBody).toHaveBeenCalledOnce();
    expect(body.locked).toBe(false);
    expect(onEvent).not.toHaveBeenCalled();
    expect(settle).not.toHaveBeenCalled();
  });

  test("cancelling on a token suppresses later frames in the same chunk", async () => {
    const first: ChatEvent = { type: "token", value: "First " };
    const chunk = encode(
      frame(first) + frame({ type: "token", value: "next" }),
    );
    const cancelBody = vi.fn();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk);
      },
      cancel: cancelBody,
    });
    const events: ChatEvent[] = [];
    const settle = vi.fn();
    const cancel = readChat(
      "Why?",
      async () => new Response(body),
      (event) => {
        events.push(event);
        cancel();
      },
    ).fork(settle, settle);
    await setImmediate();
    expect(events).toEqual([first]);
    expect(cancelBody).toHaveBeenCalledOnce();
    expect(body.locked).toBe(false);
    expect(settle).not.toHaveBeenCalled();
  });
});
