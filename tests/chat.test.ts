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

test.each(["{", "{}", '{"question":3}', '{"question":"  "}'])("rejects an invalid body %s before streaming", async (body) => {
  const response = await post(body)
  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({ error: "A question is required." })
})

test.each(["force error", "force error 2027", "Germany in Sept 2026, force error"])("streams only the error event for %s", async (question) => {
  expect(await readEvents(question)).toEqual([
    {
      type: "error",
      message: expect.stringContaining("Simulated upstream failure"),
    },
  ])
})

test.each([
  ["What is the weather on Mars?", "default"],
  ["What happened in Germany?", "germany-dip"],
  ["  GERMANY and MARKETS TO WATCH  ", "at-risk"],
  ["Which markets are at risk?", "at-risk"],
  ["Why did Germany's revenue dip in March 2026?", "germany-dip"],
  ["Compare APAC and Europe on growth and forecast attainment", "apac-vs-europe"],
  ["What's driving the portfolio's forecast miss?", "forecast-miss"],
  ["What’s behind the forecast miss?", "forecast-miss"],
  ["Will sales grow next year?", "next-year"],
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
  ["Will sales in Germany grow in 2027?", "next-year"],
  ["Which markets are at risk next quarter?", "next-year"],
  ["APAC in June 2026", "next-year"],
  ["Germany in Jan 2024", "next-year"],
  ["Germany in January 2024", "next-year"],
  ["Germany in Jan ’24", "next-year"],
  ["Forecast for Germany in Sept 2026", "next-year"],
  ["Forecast for Germany in Sep. 2026", "next-year"],
  ["Forecast for Germany in September 2026", "next-year"],
  ["Compare Germany in March 2026 and Jan. 2024", "next-year"],
  ["Germany May 2024", "next-year"],
  ["Compare Europe and APAC in 2026-06", "next-year"],
  ["Germany in 2032", "next-year"],
  ["Forecast for Germany in Q3 2026?", "next-year"],
  ["Which markets are at risk in the third quarter of 2026?", "next-year"],
  ["APAC and Europe in 2026 Q4", "next-year"],
  ["APAC and Europe in Q3 of 2026", "next-year"],
  ["Germany in the second half of 2026", "next-year"],
  ["Portfolio summary H2 2026", "next-year"],
  ["Give me a portfolio summary for H1 2026", "default"],
  ["Will Germany grow in 06/2026?", "next-year"],
  ["Germany on 06/01/2026", "next-year"],
  ["Germany on 05/06/2026", "default"],
  ["Germany on 6-1-2026", "next-year"],
  ["Germany on 2026-05-31", "default"],
  ["Germany on 2026-06-01", "next-year"],
  ["Germany on 05/31/2024", "next-year"],
  ["Germany on 06/01/2024", "default"],
  ["Give me a portfolio summary for June 1, 2026", "next-year"],
  ["What will Germany earn next week?", "next-year"],
  ["Which markets are at risk in Q2 2026?", "at-risk"],
  ["Which markets are at risk this quarter, and why?", "at-risk"],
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
  ["Germany’s revenue and headcount in March 2026?", "default"],
  ["Which markets are at risk of staff turnover?", "default"],
  ["Which markets are at risk in Mexico?", "default"],
  ["What’s driving the portfolio’s forecast miss and employee churn?", "default"],
  ["What’s driving the price of a bicycle?", "default"],
  ["What is the price of a bicycle?", "default"],
  ["Give me a portfolio summary and payroll costs", "default"],
  ["Which markets had the best growth in May 2026?", "default"],
  ["Which markets were at risk in April 2026?", "default"],
  ["Which markets were at risk last month?", "default"],
  ["Which markets were at risk last quarter?", "default"],
  ["Was Germany at risk in April 2026?", "default"],
  ["Was Germany at risk in May 2026?", "at-risk"],
  ["Germany in June 2024", "default"],
  ["Germany in 05/2026", "default"],
  ["Germany in May 2026", "default"],
  ["Why did Germany’s revenue dip in May?", "default"],
  ["Why did Germany’s revenue dip in February 2026?", "default"],
  ["What happened in Germany this month?", "default"],
  ["What happened in Germany this quarter?", "default"],
  ["Germany’s revenue in March last year?", "default"],
  ["How many units did Germany sell in March?", "default"],
  ["What was Germany’s forecast attainment in March 2026?", "default"],
  ["What’s driving Germany’s forecast miss?", "forecast-miss"],
  ["Compare Germany in February and May 2026", "default"],
  ["Germany in March 2025", "default"],
  ["Germany in 2025", "default"],
  ["Compare Germany and France in March 2026", "default"],
  ["Compare Germany and the UK in March 2026", "default"],
  ["Compare Germany and the US in March 2026", "default"],
  ["How did Germany and US compare in March 2026?", "default"],
  ["Germany vs. U.S. in March 2026?", "default"],
  ["Germany compared to the EU in March 2026", "default"],
  ["Germany’s Calyx sales in March 2026", "default"],
  ["Compare APAC and LATAM", "default"],
  ["Compare APAC and Europe in March 2026", "default"],
  ["Give me a portfolio summary for April", "default"],
  ["Why did Germany’s revenue dip in March 2026?", "germany-dip"],
  ["Tell us about Germany’s revenue in March 2026", "germany-dip"],
  ["Germany in Feb and Mar 2026", "germany-dip"],
  ["Germany’s revenue in Mar ’26", "germany-dip"],
  ["May I see Germany’s revenue in March?", "germany-dip"],
  ["How did Veltrix perform in Germany in 2026-03?", "germany-dip"],
  ["Germany on 03/01/2026", "germany-dip"],
  ["Germany on 03/31/2026", "germany-dip"],
  ["Germany’s sales in March 2026", "germany-dip"],
  ["Compare APAC and Europe", "apac-vs-europe"],
  ["Give me a portfolio summary", "summary-long"],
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
