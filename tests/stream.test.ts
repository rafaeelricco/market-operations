import { setImmediate, setTimeout } from "node:timers/promises"
import { expect, expectTypeOf, test, vi } from "vitest"
import { failure } from "@lib/failure"
import type { Future } from "@lib/future"
import { Stream } from "@lib/stream"

test("forks open independently and cancelling one closes its generator without delivering a queued value", async () => {
  const opened: AbortSignal[] = []
  const closed = Promise.withResolvers<void>()
  const resumed = vi.fn()
  const stream = Stream.create<never, number>(async function* (signal) {
    opened.push(signal)
    const run = opened.length
    try {
      yield run
      resumed(run)
      return { type: "complete" }
    } finally {
      if (signal.aborted) closed.resolve()
    }
  })
  const visit = vi.fn()
  const settle = vi.fn()
  const done = Promise.withResolvers<void>()
  const work = stream.forEach(visit)
  expect(opened).toHaveLength(0)
  const cancel = work.fork(settle, settle)
  work.fork(done.reject, done.resolve)
  cancel()
  await Promise.all([closed.promise, done.promise])
  expect(opened.map((signal) => signal.aborted)).toEqual([true, false])
  expect(visit).toHaveBeenCalledExactlyOnceWith(2)
  expect(resumed).toHaveBeenCalledExactlyOnceWith(2)
  expect(settle).not.toHaveBeenCalled()
})

test("cancelling an abortable wait closes the source without leaking an AbortError", async () => {
  const closed = Promise.withResolvers<void>()
  const stream = Stream.create<never, number>(async function* (signal) {
    try {
      yield await setTimeout(1000, 1, { signal })
      return { type: "complete" }
    } finally {
      closed.resolve()
    }
  })
  const visit = vi.fn()
  const settle = vi.fn()
  const cancel = stream.forEach(visit).fork(settle, settle)
  cancel()
  await closed.promise
  await setImmediate()
  expect(visit).not.toHaveBeenCalled()
  expect(settle).not.toHaveBeenCalled()
})

test("cancelling from a visitor also silences an aborted wait in generator cleanup", async () => {
  const closing = Promise.withResolvers<void>()
  const stream = Stream.create<never, number>(async function* (signal) {
    try {
      yield 1
      return { type: "complete" }
    } finally {
      closing.resolve()
      await setTimeout(1000, undefined, { signal })
    }
  })
  const settle = vi.fn()
  const cancel = stream.forEach(() => cancel()).fork(settle, settle)
  await closing.promise
  await setImmediate()
  expect(settle).not.toHaveBeenCalled()
})

test("forEach delivers values in order and rejects with the original typed failure", async () => {
  const reason = failure("unavailable", { status: 503 })
  const stream = Stream.create<typeof reason, number>(async function* () {
    yield 1
    yield 2
    return { type: "failed", failure: reason }
  })
  const values: number[] = []
  const work = stream.forEach((value) => values.push(value))
  expectTypeOf(work).toEqualTypeOf<Future<typeof reason, void>>()
  const outcome = Promise.withResolvers<void>()
  work.fork(outcome.reject, outcome.resolve)
  await expect(outcome.promise).rejects.toBe(reason)
  expect(values).toEqual([1, 2])
})
