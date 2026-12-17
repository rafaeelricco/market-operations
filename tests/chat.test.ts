import { afterEach, assert, expect, test, vi } from "vitest"
import { POST } from "@/app/api/chat/route"
import { fixtureById } from "@/tests/chat-fixtures"
import { chatEvent } from "@api/chat"

const post = (body: string, signal: AbortSignal | null = null) => POST(new Request("http://localhost/api/chat", { method: "POST", body, signal }))

const send = (question: string, signal: AbortSignal | null = null) => post(JSON.stringify({ question }), signal)

async function readEvents(question: string) {
  vi.useFakeTimers()
  const response = await send(question)
  expect(response.headers.get("content-type")).toBe("text/event-stream")
  const body = response.text()
  await vi.runAllTimersAsync()

  const frames = (await body).split("\n\n")
  expect(frames.at(-1)).toBe("")
  const prefix = "data: "
  return frames.slice(0, -1).map((frame) => {
    expect(frame.startsWith(prefix)).toBe(true)
    return chatEvent.parse(JSON.parse(frame.slice(prefix.length)))
  })
}

afterEach(() => {
  vi.useRealTimers()
})

test.each(["{", '{"question":"  "}'])("rejects an invalid body %s before streaming", async (body) => {
  const response = await post(body)
  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({ error: "A question is required." })
})

test.each(["force error", "Germany in Sept 2026, force error"])("streams only the error event for %s", async (question) => {
  expect(await readEvents(question)).toEqual([
    {
      type: "error",
      message: expect.stringContaining("Simulated upstream failure"),
    },
  ])
})

test.each([
  ["Which markets are at risk this quarter, and why?", "at-risk"],
  ["Why did Germany’s revenue dip in March 2026?", "germany-dip"],
  ["Compare APAC and Europe on growth and forecast attainment", "apac-vs-europe"],
  ["What's driving the portfolio's forecast miss?", "forecast-miss"],
  ["Give me a portfolio summary", "summary-long"],
  ["How did Veltrix perform in Germany in 2026-03?", "germany-dip"],
  ["What is the weather on Mars?", "default"],
  ["Why did Germany’s revenue dip in February 2026?", "default"],
  ["How many units did Germany sell in March?", "default"],
  ["Germany’s Calyx sales in March 2026", "default"],
  ["Compare Germany and the US in March 2026", "default"],
  ["Which markets were at risk last quarter?", "default"],
  ["Will sales grow next year?", "next-year"],
  ["Compare Germany in March 2026 and Jan. 2024", "next-year"],
  ["Forecast for Germany in Q3 2026?", "next-year"],
  ["Germany on 05/06/2026", "default"],
  ["Germany on 06/01/2026", "next-year"],
])("streams %s using the %s fixture", async (question, id) => {
  const { kind, answer } = fixtureById(id)
  const { text, ...metadata } = answer
  const events = await readEvents(question)

  const tokens = events.slice(0, -1).map((event) => {
    assert(event.type === "token", "Expected only tokens before done")
    return event.value
  })
  expect(tokens.length).toBeGreaterThan(1)
  expect(tokens.join("")).toBe(text)
  expect(events.at(-1)).toEqual({ type: "done", kind, ...metadata })
})

test("an already aborted request emits no frames or timers", async () => {
  vi.useFakeTimers()
  const response = await send("Germany", AbortSignal.abort())
  expect(await response.text()).toBe("")
  expect(vi.getTimerCount()).toBe(0)
})

test.each(["request abort", "reader cancellation"])("%s interrupts the 35 ms delay and ends the pending read", async (action) => {
  vi.useFakeTimers()
  const controller = new AbortController()
  const response = await send("Germany", controller.signal)
  if (!response.body) throw new Error("Expected a streaming response")
  const reader = response.body.getReader()
  const first = await reader.read()
  expect(first.done).toBe(false)
  const delivered = vi.fn()
  const second = reader.read().then(delivered)
  await vi.advanceTimersByTimeAsync(34)
  expect(delivered).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  await second
  expect(delivered).toHaveBeenCalledWith(expect.objectContaining({ done: false }))
  const pending = reader.read()
  expect(vi.getTimerCount()).toBe(1)
  if (action === "request abort") controller.abort()
  else await reader.cancel()
  expect(vi.getTimerCount()).toBe(0)
  expect((await pending).done).toBe(true)
  reader.releaseLock()
})
