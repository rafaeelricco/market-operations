/*
A lazy sequence of values with a typed terminal outcome.
Each fork owns its source and abort signal. Cancellation closes the source without settling the future.
*/

export { type StreamEnd, Stream }

import { Future } from "@lib/future"

type StreamEnd<E> = { type: "complete" } | { type: "failed"; failure: E }
type Source<E, T> = (signal: AbortSignal) => AsyncGenerator<T, StreamEnd<E>, void>
type Stream<E, T> = { forEach: (visit: (value: T) => void) => Future<E, void> }

const Stream = { create }

function create<E, T>(open: Source<E, T>): Stream<E, T> {
  return {
    forEach: (visit) =>
      Future.create<E, void>((reject, resolve) => {
        const controller = new AbortController()
        void consume(open, controller.signal, visit, reject, resolve).catch((error: unknown) => {
          if (!isCancellation(controller.signal, error)) throw error
        })
        return () => controller.abort()
      }),
  }
}

async function consume<E, T>(open: Source<E, T>, signal: AbortSignal, visit: (value: T) => void, reject: (failure: E) => void, resolve: () => void): Promise<void> {
  const source = open(signal)
  try {
    while (!signal.aborted) {
      const step = await source.next()
      if (signal.aborted) return
      if (step.done) return settle(step.value, reject, resolve)
      visit(step.value)
    }
  } finally {
    await source.return({ type: "complete" })
  }
}

function isCancellation(signal: AbortSignal, error: unknown): boolean {
  return signal.aborted && (error === signal.reason || (error instanceof Error && error.name === "AbortError"))
}

function settle<E>(end: StreamEnd<E>, reject: (failure: E) => void, resolve: () => void): void {
  switch (end.type) {
    case "complete":
      return resolve()
    case "failed":
      return reject(end.failure)
    default:
      return end satisfies never
  }
}
