// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"
import { useCopy } from "@ui/use-copy"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const clipboard = () => {
  const writeText = vi.fn<Clipboard["writeText"]>()
  vi.stubGlobal("navigator", { clipboard: { writeText } })
  return writeText
}

test("a rejected write can be retried and reset", async () => {
  const write = clipboard().mockRejectedValueOnce(new DOMException("Denied", "NotAllowedError")).mockResolvedValueOnce()
  const { result } = renderHook(useCopy)
  await act(async () => result.current.copy("one"))
  expect(result.current.status).toBe("failed")
  await act(async () => result.current.copy("two"))
  expect(write).toHaveBeenLastCalledWith("two")
  expect(result.current.status).toBe("copied")
  act(() => result.current.reset())
  expect(result.current.status).toBe("idle")
})

test("a late rejection cannot replace success for the same text", async () => {
  const first = Promise.withResolvers<void>()
  const second = Promise.withResolvers<void>()
  clipboard().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  const { result } = renderHook(useCopy)
  act(() => result.current.copy("one"))
  expect(result.current.status).toBe("copying")
  act(() => result.current.copy("one"))
  await act(async () => second.resolve())
  expect(result.current.status).toBe("copied")
  await act(async () => first.reject(new Error("Late")))
  expect(result.current.status).toBe("copied")
})
