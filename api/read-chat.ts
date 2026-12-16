/*
The cancellable reader for the copilot event stream.

    readChat
        |-- 1. post         --> response body
        |-- 2. readResponse --> acquire and release the body reader
        |-- 3. readFrames   --> complete frames across chunk boundaries
        +--> 4. eventOf     --> validated events for the caller

The reader reports `rejected`, `network` or `malformed`. Cancellation suppresses further events and settlement.
*/

export { type ReadFailure, readChat };

import { type Failure, failure } from "@lib/error";
import { Future } from "@lib/future";
import { type Result, andThen } from "@lib/result";
import { type ChatEvent, chatEvent } from "@api/chat";

type ReadFailure =
  | Failure<"rejected", { status: number }>
  | Failure<"malformed">
  | Failure<"network">;

function readChat(
  question: string,
  post: typeof fetch,
  onEvent: (event: ChatEvent) => void,
): Future<ReadFailure, void> {
  return Future.create<ReadFailure, void>((reject, resolve) => {
    const controller = new AbortController();
    const { signal } = controller;
    void post("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
      signal,
    })
      .then(
        (response) => readResponse(response, signal, onEvent),
        (): ReadFailure => failure("network"),
      )
      .then((reason) => {
        if (signal.aborted) return;
        if (reason) reject(reason);
        else resolve();
      });
    return () => controller.abort();
  });
}

async function readResponse(
  response: Response,
  signal: AbortSignal,
  onEvent: (event: ChatEvent) => void,
): Promise<ReadFailure | null> {
  const { body, ok, status } = response;
  if (signal.aborted || !ok || !body) {
    void body?.cancel().catch(() => undefined);
    return signal.aborted ? null : failure("rejected", { status });
  }
  if (body.locked) return failure("network");
  const reader = body.getReader();
  const cancel = () => void reader.cancel().catch(() => undefined);
  signal.addEventListener("abort", cancel);
  try {
    const reason = await readFrames(reader, signal, onEvent);
    if (reason?.type === "malformed") cancel();
    return reason;
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

async function readFrames(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  signal: AbortSignal,
  onEvent: (event: ChatEvent) => void,
): Promise<ReadFailure | null> {
  const decoder = new TextDecoder();
  let buffer = "";
  while (!signal.aborted) {
    const chunk = await reader.read().catch(() => null);
    if (chunk === null) return failure("network");
    if (chunk.done) return null;
    buffer += decoder.decode(chunk.value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    const malformed = deliverFrames(frames, signal, onEvent);
    if (malformed) return malformed;
  }
  return null;
}

function deliverFrames(
  frames: readonly string[],
  signal: AbortSignal,
  onEvent: (event: ChatEvent) => void,
): Failure<"malformed"> | null {
  for (const frame of frames) {
    if (signal.aborted) break;
    if (!frame.trim()) continue;
    const event = eventOf(frame);
    if (!event.ok) return event.error;
    onEvent(event.value);
  }
  return null;
}

const PREFIX = "data: ";
const MALFORMED_FRAME = { ok: false, error: failure("malformed") } as const;

const eventOf = (frame: string): Result<Failure<"malformed">, ChatEvent> => {
  if (!frame.startsWith(PREFIX)) return MALFORMED_FRAME;
  return andThen(jsonOf(frame.slice(PREFIX.length)), (json) => {
    const parsed = chatEvent.safeParse(json);
    return parsed.success ? { ok: true, value: parsed.data } : MALFORMED_FRAME;
  });
};

const jsonOf = (text: string): Result<Failure<"malformed">, unknown> => {
  try {
    const value: unknown = JSON.parse(text);
    return { ok: true, value };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return MALFORMED_FRAME;
  }
};
