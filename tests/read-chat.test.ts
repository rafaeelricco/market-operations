import { setImmediate } from "node:timers/promises"
import { describe, expect, test, vi } from "vitest"
import { failure } from "@lib/failure"
import { readChat } from "@api/read-chat"
import { POST } from "@/app/api/chat/route"
import type { ChatContext, ChatEvent, DoneEvent } from "@api/chat-contract"

const route: typeof fetch = async (_input, init) => POST(new Request("http://localhost/api/chat", init))

const bodyOf = (chunks: Uint8Array[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(chunk))
      controller.close()
    },
  })

const encode = (text: string) => new TextEncoder().encode(text)
const frame = (event: ChatEvent) => `data: ${JSON.stringify(event)}\n\n`

const read = (question: string, post: typeof fetch, context?: ChatContext): { events: ChatEvent[]; outcome: Promise<void> } => {
  const events: ChatEvent[] = []
  const { promise, reject, resolve } = Promise.withResolvers<void>()
  readChat({ question, context }, post)
    .forEach((event) => events.push(event))
    .fork(reject, resolve)
  return { events, outcome: promise }
}

describe("readChat", () => {
  test("posts the question with the dashboard context it was asked from", async () => {
    const post = vi.fn<typeof fetch>(async () => new Response(bodyOf([])))
    const context: ChatContext = { marketId: "de", period: "2026-03" }
    const { outcome } = read("Why did revenue dip here?", post, context)
    await expect(outcome).resolves.toBeUndefined()
    expect(post).toHaveBeenCalledExactlyOnceWith("/api/chat", expect.objectContaining({ method: "POST", body: JSON.stringify({ question: "Why did revenue dip here?", context }) }))
  })

  test("posts only the question when no context is given", async () => {
    const post = vi.fn<typeof fetch>(async () => new Response(bodyOf([])))
    await read("Why?", post).outcome
    expect(post.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ question: "Why?" }))
  })

  test("delivers the error event and resolves", async () => {
    const { events, outcome } = read("force error", route)
    await expect(outcome).resolves.toBeUndefined()
    expect(events).toEqual([
      {
        type: "error",
        message: expect.stringContaining("Simulated upstream failure"),
      },
    ])
  })

  test("rejects a blank question as rejected 400", async () => {
    const { events, outcome } = read("  ", route)
    await expect(outcome).rejects.toEqual(failure("rejected", { status: 400 }))
    expect(events).toEqual([])
  })

  test("a failed fetch is a network failure", async () => {
    const { outcome } = read("Why?", async () => Promise.reject(new TypeError("offline")))
    await expect(outcome).rejects.toEqual(failure("network"))
  })

  test("a rejected response discards its unused body", async () => {
    const cancel = vi.fn()
    const body = new ReadableStream<Uint8Array>({ cancel })
    const { outcome } = read("Why?", async () => new Response(body, { status: 503 }))
    await expect(outcome).rejects.toEqual(failure("rejected", { status: 503 }))
    expect(cancel).toHaveBeenCalledOnce()
    expect(body.locked).toBe(false)
  })

  test("a response without a body preserves the HTTP status", async () => {
    const { outcome } = read("Why?", async () => new Response(null, { status: 204 }))
    await expect(outcome).rejects.toEqual(failure("rejected", { status: 204 }))
  })

  test("a failed read releases the reader and reports a network failure", async () => {
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error("connection dropped"))
      },
    })
    const { outcome } = read("Why?", async () => new Response(body))
    await expect(outcome).rejects.toEqual(failure("network"))
    expect(body.locked).toBe(false)
  })

  test("joins a frame split across chunks, even inside a character", async () => {
    const token: ChatEvent = { type: "token", value: "Germany’s " }
    const done: DoneEvent = {
      type: "done",
      kind: "abstain",
      citations: [],
      confidence: "low",
    }
    const bytes = encode(frame(token) + frame(done))
    const body = bodyOf(Array.from(bytes, (byte) => Uint8Array.of(byte)))
    const { events, outcome } = read("Why?", async () => new Response(body))
    await expect(outcome).resolves.toBeUndefined()
    expect(body.locked).toBe(false)
    expect(events).toEqual([token, done])
  })

  test("ignores an empty frame split across chunks without losing the next event", async () => {
    const token: ChatEvent = { type: "token", value: "Hi " }
    const done: DoneEvent = { type: "done", kind: "abstain", citations: [], confidence: "low" }
    const body = bodyOf([encode(frame(token) + "\n"), encode("\n" + frame(done))])
    const { events, outcome } = read("Why?", async () => new Response(body))
    await expect(outcome).resolves.toBeUndefined()
    expect(events).toEqual([token, done])
  })

  test.each([
    ["invalid JSON", "data: {nope}\n\n"],
    ["an unknown event", 'data: {"type":"ping"}\n\n'],
    ["a missing prefix", '{"type":"token","value":"x"}\n\n'],
  ])("stops at the first malformed frame: %s", async (_, bad) => {
    const text = frame({ type: "token", value: "Hi " }) + bad + frame({ type: "token", value: "after" })
    const cancel = vi.fn()
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encode(text))
      },
      cancel,
    })
    const { events, outcome } = read("Why?", async () => new Response(body))
    await expect(outcome).rejects.toEqual(failure("malformed"))
    expect(events).toEqual([{ type: "token", value: "Hi " }])
    expect(cancel).toHaveBeenCalledOnce()
    expect(body.locked).toBe(false)
  })

  test("delivers complete tokens and resolves when the stream ends mid-frame", async () => {
    const body = bodyOf([encode(frame({ type: "token", value: "Half" }) + 'data: {"type":"do')])
    const { events, outcome } = read("Why?", async () => new Response(body))
    await expect(outcome).resolves.toBeUndefined()
    expect(events).toEqual([{ type: "token", value: "Half" }])
    expect(body.locked).toBe(false)
  })

  test("cancelling before headers discards a late body without reading it", async () => {
    const headers = Promise.withResolvers<Response>()
    const post = vi.fn<typeof fetch>(() => headers.promise)
    const pull = vi.fn()
    const cancelBody = vi.fn()
    const body = new ReadableStream<Uint8Array>({ pull, cancel: cancelBody }, { highWaterMark: 0 })
    const onEvent = vi.fn()
    const settle = vi.fn()
    const read = readChat({ question: "Why?" }, post).forEach(onEvent)
    expect(post).not.toHaveBeenCalled()
    const cancel = read.fork(settle, settle)
    cancel()
    expect(post.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
    headers.resolve(new Response(body))
    await setImmediate()
    expect(cancelBody).toHaveBeenCalledOnce()
    expect(pull).not.toHaveBeenCalled()
    expect(body.locked).toBe(false)
    expect(onEvent).not.toHaveBeenCalled()
    expect(settle).not.toHaveBeenCalled()
  })

  test("cancelling a pending read releases its lock without settlement", async () => {
    const pending = Promise.withResolvers<void>()
    const cancelBody = vi.fn()
    const body = new ReadableStream<Uint8Array>({ pull: () => pending.resolve(), cancel: cancelBody }, { highWaterMark: 0 })
    const onEvent = vi.fn()
    const settle = vi.fn()
    const cancel = readChat({ question: "Why?" }, async () => new Response(body))
      .forEach(onEvent)
      .fork(settle, settle)
    await pending.promise
    expect(body.locked).toBe(true)
    cancel()
    await setImmediate()
    expect(cancelBody).toHaveBeenCalledOnce()
    expect(body.locked).toBe(false)
    expect(onEvent).not.toHaveBeenCalled()
    expect(settle).not.toHaveBeenCalled()
  })

  test("cancelling on a token suppresses later frames in the same chunk", async () => {
    const first: ChatEvent = { type: "token", value: "First " }
    const chunk = encode(frame(first) + frame({ type: "token", value: "next" }))
    const cancelBody = vi.fn()
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk)
      },
      cancel: cancelBody,
    })
    const events: ChatEvent[] = []
    const settle = vi.fn()
    const cancel = readChat({ question: "Why?" }, async () => new Response(body))
      .forEach((event) => {
        events.push(event)
        cancel()
      })
      .fork(settle, settle)
    await setImmediate()
    expect(events).toEqual([first])
    expect(cancelBody).toHaveBeenCalledOnce()
    expect(body.locked).toBe(false)
    expect(settle).not.toHaveBeenCalled()
  })
})
