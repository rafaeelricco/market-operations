/*
The cancellable reader for the copilot event stream.

    readChat
        |-- 1. post         --> response body
        |-- 2. readResponse --> acquire and release the body reader
        |-- 3. readFrames   --> complete frames across chunk boundaries
        +--> 4. eventOf     --> validated events for the caller

The reader reports `rejected`, `network` or `malformed`. Cancellation suppresses further events and settlement.
*/

export { type ReadFailure, readChat }

import { type Failure, failure } from "@lib/failure"
import { Future } from "@lib/future"
import { type ChatEvent, type ChatRequest, chatEvent } from "@api/chat-contract"

type ReadFailure = Failure<"rejected", { status: number }> | Failure<"malformed"> | Failure<"network">

function readChat(question: string, post: typeof fetch, onEvent: (event: ChatEvent) => void): Future<ReadFailure, void> {
  return Future.create<ReadFailure, void>((reject, resolve) => {
    const controller = new AbortController()
    const { signal } = controller
    void post("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question } satisfies ChatRequest),
      signal,
    })
      .then(
        (response) => readResponse(response, signal, onEvent),
        (): ReadFailure => failure("network")
      )
      .then((reason) => {
        if (signal.aborted) return
        if (reason) reject(reason)
        else resolve()
      })
    return () => controller.abort()
  })
}

async function readResponse(response: Response, signal: AbortSignal, onEvent: (event: ChatEvent) => void): Promise<ReadFailure | null> {
  const { body, ok, status } = response
  if (signal.aborted || !ok || !body) {
    void body?.cancel().catch(() => undefined)
    return signal.aborted ? null : failure("rejected", { status })
  }
  if (body.locked) return failure("network")
  const reader = body.getReader()
  const cancel = () => void reader.cancel().catch(() => undefined)
  signal.addEventListener("abort", cancel)
  try {
    const reason = await readFrames(reader, signal, onEvent)
    if (reason?.type === "malformed") cancel()
    return reason
  } finally {
    signal.removeEventListener("abort", cancel)
    reader.releaseLock()
  }
}

async function readFrames(reader: ReadableStreamDefaultReader<Uint8Array>, signal: AbortSignal, onEvent: (event: ChatEvent) => void): Promise<ReadFailure | null> {
  const decoder = new TextDecoder()
  let buffer = ""
  while (!signal.aborted) {
    const chunk = await reader.read().catch(() => null)
    if (chunk === null) return failure("network")
    if (chunk.done) return null
    buffer += decoder.decode(chunk.value, { stream: true })
    const frames = buffer.split("\n\n")
    buffer = frames.pop() ?? ""
    const malformed = deliverFrames(frames, signal, onEvent)
    if (malformed) return malformed
  }
  return null
}

function deliverFrames(frames: readonly string[], signal: AbortSignal, onEvent: (event: ChatEvent) => void): Failure<"malformed"> | null {
  for (const frame of frames) {
    if (signal.aborted) break
    if (!frame.trim()) continue
    const event = eventOf(frame)
    if (event.type === "malformed") return event
    onEvent(event)
  }
  return null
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
