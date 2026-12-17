import { expect, test, vi } from "vitest"
import { Future } from "@lib/future"

test("Future.fork starts independent runs and cancellation silences only its run", () => {
  const cleanup = vi.fn()
  const runs: Array<(value: number) => void> = []
  const work = Future.create<string, number>((_reject, resolve) => {
    runs.push(resolve)
    return cleanup
  })
  const success = vi.fn()
  const rejected = vi.fn()
  expect(runs).toHaveLength(0)
  const cancel = work.fork(rejected, success)
  work.fork(rejected, success)
  expect(runs).toHaveLength(2)
  cancel()
  cancel()
  runs.forEach((resolve, index) => resolve(index))
  expect(cleanup).toHaveBeenCalledOnce()
  expect(success).toHaveBeenCalledExactlyOnceWith(1)
  expect(rejected).not.toHaveBeenCalled()
})
