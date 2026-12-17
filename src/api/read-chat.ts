/*
The cancellable reader for the copilot event stream.

    readChat
        |-- 1. post         --> question and dashboard context out, response body back
        |-- 2. readResponse --> acquire and release the body reader
        |-- 3. readFrames   --> complete frames across chunk boundaries
        +--> 4. eventOf     --> validated events for the caller

The reader reports `rejected`, `network` or `malformed`. Cancellation suppresses further events and settlement.
*/

export { type ReadFailure, readChat }

import { type Failure, failure } from "@lib/failure"
import { type StreamEnd, Stream } from "@lib/stream"
import { type ChatEvent, type ChatRequest, chatEvent } from "@api/chat-contract"

type ReadFailure = Failure<"rejected", { status: number }> | Failure<"malformed"> | Failure<"network">
type ChatSource = AsyncGenerator<ChatEvent, StreamEnd<ReadFailure>, void>

function readChat(request: ChatRequest, post: typeof fetch): Stream<ReadFailure, ChatEvent> {
  return Stream.create(async function* (signal): ChatSource {
    const body = JSON.stringify(request)
    let response: Response
    try {
      response = await post("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal,
      })
    } catch {
      return { type: "failed", failure: failure("network") }
    }
    return yield* readResponse(response, signal)
  })
}

async function* readResponse(response: Response, signal: AbortSignal): ChatSource {
  const { body, ok, status } = response
  if (signal.aborted || !ok || !body) {
    void body?.cancel().catch(() => undefined)
    return { type: "failed", failure: failure("rejected", { status }) }
  }
  if (body.locked) return { type: "failed", failure: failure("network") }
  const reader = body.getReader()
  const cancel = () => void reader.cancel().catch(() => undefined)
  signal.addEventListener("abort", cancel)
  try {
    return yield* readFrames(reader)
  } finally {
    signal.removeEventListener("abort", cancel)
    if (!signal.aborted) cancel()
    reader.releaseLock()
  }
}

async function* readFrames(reader: ReadableStreamDefaultReader<Uint8Array>): ChatSource {
  const decoder = new TextDecoder()
  let buffer = ""
  while (true) {
    let chunk: ReadableStreamReadResult<Uint8Array>
    try {
      chunk = await reader.read()
    } catch {
      return { type: "failed", failure: failure("network") }
    }
    if (chunk.done) return { type: "complete" }
    const { frames, tail } = framesOf(buffer + decoder.decode(chunk.value, { stream: true }))
    buffer = tail
    for (const frame of frames) {
      const event = eventOf(frame)
      if (event.type === "malformed") return { type: "failed", failure: event }
      yield event
    }
  }
}

const SEPARATOR = "\n\n"

function framesOf(text: string): { frames: string[]; tail: string } {
  const frames: string[] = []
  let start = 0
  while (true) {
    const end = text.indexOf(SEPARATOR, start)
    if (end === -1) return { frames, tail: text.slice(start) }
    const frame = text.slice(start, end)
    if (frame.trim()) frames.push(frame)
    start = end + SEPARATOR.length
  }
}

const PREFIX = "data: "
const MALFORMED_FRAME = failure("malformed")

function eventOf(frame: string): ChatEvent | Failure<"malformed"> {
  if (!frame.startsWith(PREFIX)) return MALFORMED_FRAME
  const text = frame.slice(PREFIX.length)
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return MALFORMED_FRAME
  }
  const parsed = chatEvent.safeParse(json)
  return parsed.success ? parsed.data : MALFORMED_FRAME
}
