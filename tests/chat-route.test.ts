import { afterEach, assert, expect, test, vi } from "vitest"
import { POST } from "@/app/api/chat/route"
import fixtures from "@/fixtures.json"
import { fixtureById } from "@/tests/chat-fixtures"
import { type ChatContext, chatEvent } from "@api/chat-contract"

const post = (body: string, signal: AbortSignal | null = null) => POST(new Request("http://localhost/api/chat", { method: "POST", body, signal }))

const send = (question: string, signal: AbortSignal | null = null, context?: ChatContext) => post(JSON.stringify({ question, context }), signal)

async function readEvents(question: string, context?: ChatContext) {
  vi.useFakeTimers()
  const response = await send(question, null, context)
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

test.each(["{", '{"question":"  "}', '{"question":"Germany","context":"de"}', '{"question":"Germany","context":{"marketId":7}}'])("rejects an invalid body %s before streaming", async (body) => {
  const response = await post(body)
  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({ error: "A question is required." })
})

test.each(["force error", "Please force error", "Germany in Sept 2026, force error", "Germany on 02/29/2026, force error"])("streams only the error event for %s", async (question) => {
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

test.each([
  ["What is driving the portfolio's forecast miss?", "forecast-miss", 4],
  ["What is behind the forecast miss?", "forecast-miss", 4],
  ["Why are we missing forecast?", "forecast-miss", 4],
  ["What markets are at risk this quarter?", "at-risk", 8],
  ["Which countries are at risk?", "at-risk", 8],
  ["Why did Germany's revenue drop in March?", "germany-dip", 3],
  ["Why did Germany's revenue fall in March 2026?", "germany-dip", 3],
  ["Why has Germany's revenue declined in March 2026?", "germany-dip", 3],
  ["Could you please tell us about Germany in March 2026?", "germany-dip", 3],
  ["Compare APAC vs Europe on growth", "apac-vs-europe", 2],
  ["Compare Europe vs APAC on growth", "apac-vs-europe", 2],
  ["APAC vs. Europe", "apac-vs-europe", 2],
  ["Europe versus APAC", "apac-vs-europe", 2],
  ["Compare APAC and Europe on forecast attainment and growth", "apac-vs-europe", 2],
  ["Can you compare APAC and Europe?", "apac-vs-europe", 2],
  ["Compare APAC and Europe on market share", "default", 0],
  ["Compare APAC vs Europe on profit margin", "default", 0],
  ["Why did Germany's revenue drop in May 2026?", "default", 0],
  ["Why did France's revenue drop in March 2026?", "default", 0],
  ["Tell me about Germany", "default", 0],
  ["Can you tell me about Germany?", "default", 0],
  ["Can you predict Germany in March 2026?", "next-year", 0],
] as const)("answers the rewording %s with the %s fixture", async (question, id, cited) => {
  const { kind, answer } = fixtureById(id)
  const done = (await readEvents(question)).at(-1)
  expect(done).toEqual({ type: "done", kind, citations: answer.citations, confidence: answer.confidence })
  expect(answer.citations).toHaveLength(cited)
})

const germanyInMarch = { marketId: "de", period: "2026-03" }
const veltrixInGermany = { ...germanyInMarch, productId: "veltrix" }

test.each([
  ["Why did revenue dip here?", germanyInMarch, "germany-dip", 3],
  ["Why did revenue dip here this month?", germanyInMarch, "germany-dip", 3],
  ["Why did this market's revenue drop in the selected month?", germanyInMarch, "germany-dip", 3],
  ["Is this country at risk?", { marketId: "de" }, "at-risk", 8],
  ["How did this product perform here this month?", veltrixInGermany, "germany-dip", 3],
  ["How did Veltrix perform here in this period?", germanyInMarch, "germany-dip", 3],
  ["Compare APAC and this region", { regionId: "eu" }, "apac-vs-europe", 2],
  ["Compare APAC and this region", { marketId: "de", regionId: "na" }, "apac-vs-europe", 2],
  ["What's driving the portfolio's forecast miss?", germanyInMarch, "forecast-miss", 4],
  ["Which markets are at risk this quarter, and why?", germanyInMarch, "at-risk", 8],
  ["Which markets are at risk this month?", undefined, "at-risk", 8],
  ["Which markets are at risk this month?", { marketId: "de" }, "at-risk", 8],
  ["Which markets are at risk this month?", germanyInMarch, "default", 0],
  ["Why did revenue dip here?", { marketId: "fr", period: "2026-03" }, "default", 0],
  ["Why did revenue dip here this month?", { marketId: "fr", period: "2026-03" }, "default", 0],
  ["Why did revenue dip here?", undefined, "default", 0],
  ["Why did revenue dip here this month?", undefined, "default", 0],
  ["Why did revenue dip here this month?", { marketId: "de", period: "2026-02" }, "default", 0],
  ["Why did revenue dip here?", { marketId: "zz" }, "default", 0],
  ["Why did revenue dip here?", { regionId: "eu" }, "default", 0],
  ["Why did revenue dip here?", { period: "2026-03" }, "default", 0],
  ["Why did revenue dip here in this period?", { marketId: "de" }, "default", 0],
  ["Why did revenue dip here in this period?", { marketId: "de", period: "2031-01" }, "default", 0],
  ["How did this product perform here this month?", germanyInMarch, "default", 0],
  ["How did this product perform here this month?", { ...germanyInMarch, productId: "calyx" }, "default", 0],
  ["How did this product perform here this month?", { ...germanyInMarch, productId: "zz" }, "default", 0],
  ["Compare APAC and this region", { regionId: "zz" }, "default", 0],
  ["Will revenue grow here?", undefined, "next-year", 0],
  ["Why did revenue dip here in June 2026?", undefined, "next-year", 0],
] as const)("answers %s asked from %j with the %s fixture", async (question, context, id, cited) => {
  const { kind, answer } = fixtureById(id)
  const done = (await readEvents(question, context)).at(-1)
  expect(done).toEqual({ type: "done", kind, citations: answer.citations, confidence: answer.confidence })
  expect(answer.citations).toHaveLength(cited)
})

test("a view reference changes the answer only when the question uses one", async () => {
  const question = "Why did revenue dip here?"
  expect(await readEvents(question, germanyInMarch)).not.toEqual(await readEvents(question))
  expect(await readEvents("Give me a portfolio summary", germanyInMarch)).toEqual(await readEvents("Give me a portfolio summary"))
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
