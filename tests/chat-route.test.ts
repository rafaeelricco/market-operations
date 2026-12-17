import { afterEach, assert, expect, test, vi } from "vitest"
import { POST } from "@/app/api/chat/route"
import fixtures from "@/fixtures.json"
import { fixtureById } from "@/tests/chat-fixtures"
import { chatEvent } from "@api/chat-contract"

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

const fallback = fixtures.default
const abstention = fixtureById("next-year")
const citations = [{ period: "2026-05" }]

test.each([
  ["missing abstention", { ...fixtures, fixtures: [] }, /missing abstention/],
  ["cited abstention", { ...fixtures, fixtures: [{ ...abstention, answer: { ...abstention.answer, citations } }] }, /citations/],
  ["wrong default kind", { ...fixtures, default: { ...fallback, kind: "normal" } }, /kind/],
  ["overconfident default", { ...fixtures, default: { ...fallback, answer: { ...fallback.answer, confidence: "high" } } }, /confidence/],
  ["cited default", { ...fixtures, default: { ...fallback, answer: { ...fallback.answer, citations } } }, /citations/],
] as const)("the route rejects invalid fixtures at startup (%s)", async (_, catalog, issue) => {
  vi.resetModules()
  vi.doMock("@/fixtures.json", () => ({ default: catalog }))
  try {
    await expect(import("@/app/api/chat/route")).rejects.toThrow(issue)
  } finally {
    vi.doUnmock("@/fixtures.json")
  }
})

test.each(["{", '{"question":"  "}'])("rejects an invalid body %s before streaming", async (body) => {
  const response = await post(body)
  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({ error: "A question is required." })
})

test.each(["force error", "Germany in Sept 2026, force error", "Germany on 02/29/2026, force error"])("streams only the error event for %s", async (question) => {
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
  ["Which markets are at risk?", "at-risk"],
  ["What’s behind the forecast miss?", "forecast-miss"],
  ["Will sales in Germany grow in March 2026?", "next-year"],
  ["How will Germany perform in 2027?", "next-year"],
  ["How will Germany perform in six months?", "next-year"],
  ["Germany in 6 months", "next-year"],
  ["How will Germany perform in FY2027?", "next-year"],
  ["Portfolio summary FY2027", "next-year"],
  ["Which markets are at risk in Q3’26?", "next-year"],
  ["Which markets are at risk in Q3 2026?", "next-year"],
  ["Which markets are at risk next fiscal year?", "next-year"],
  ["Will Germany hit its target by the end of the year?", "next-year"],
  ["Portfolio summary by year-end", "next-year"],
  ["Which markets are at risk in Q2’26?", "at-risk"],
  ["Which markets are at risk in the second quarter of 2026, and why?", "at-risk"],
  ["Which markets are at risk in 2026?", "default"],
  ["Which markets are at risk in H1’26?", "default"],
  ["Germany on 2026-03-01", "germany-dip"],
  ["Compare APAC and Europe in May 2026", "apac-vs-europe"],
  ["Compare APAC and Europe in Q2 2026", "default"],
  ["What’s driving the portfolio’s forecast miss in Q2?", "default"],
  ["Give me a portfolio summary for H1 2026", "default"],
  ["How much did Germany spend on advertising in March 2026?", "default"],
  ["What are Germany’s current sales?", "default"],
  ["Give me a 2026 annual summary", "default"],
  ["Portfolio summary for 2026", "default"],
  ["Portfolio summary for the first half of 2026", "default"],
  ["Portfolio summary for Q2 2026", "default"],
  ["How much revenue did Germany generate last quarter?", "default"],
  ["Compare APAC and Europe on profit margin", "default"],
  ["Compare APAC and Europe on growth and profit margin", "default"],
  ["What is Germany’s headcount?", "default"],
  ["Germany", "default"],
  ["Germany’s revenue", "default"],
  ["Germany’s sales", "default"],
  ["How did Veltrix perform in Germany?", "default"],
  ["Germany on 03/99/2026", "default"],
  ["Germany on 2026-03-00", "default"],
  ["Germany on 2026-03-32", "default"],
  ["Germany on 13/06/2026", "default"],
  ["Germany on 2027-00-10", "default"],
  ["Germany on 02/29/2026 and 03/01/2026", "default"],
  ["Germany on 2026-02-29 and 2026-03-01", "default"],
  ["Germany on February 29th, 2026 and March 1st, 2026", "default"],
  ["Which markets are at risk on 04/31/2026 and 05/01/2026?", "default"],
  ["Germany on 02/28/2026 and 03/01/2026", "germany-dip"],
  ["Germany on 2026-02-28 and 2026-03-01", "germany-dip"],
  ["Germany on Feb. 28, 2026 and March 1st, 2026", "germany-dip"],
  ["Which markets are at risk on 04/30/2026 and 05/01/2026?", "at-risk"],
  ["Germany on 2024-02-29", "next-year"],
  ["Germany on 2027-02-29", "default"],
  ["Germany on 02/29/2026 and 06/01/2026", "next-year"],
  ["Will sales grow on 02/29/2026?", "next-year"],
  ["Germany’s revenue and headcount in March 2026?", "default"],
  ["Which markets are at risk of staff turnover?", "default"],
  ["Which markets are at risk in Mexico?", "default"],
  ["What’s driving the portfolio’s forecast miss and employee churn?", "default"],
  ["What’s driving the price of a bicycle?", "default"],
  ["What is the price of a bicycle?", "default"],
  ["Give me a portfolio summary and payroll costs", "default"],
  ["Germany on 03/31/2026", "germany-dip"],
  ["Germany’s sales in March 2026", "germany-dip"],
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
