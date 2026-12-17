import { expect, test } from "vitest"
import data from "@/data.json"
import { fixtureById } from "@/tests/chat-fixtures"

type Row = (typeof data.series)[number]

const total = (rows: Row[], key: "actual" | "priorYear" | "forecast") => rows.reduce((sum, row) => sum + row[key], 0)
const gap = (rows: Row[]) => total(rows, "actual") - total(rows, "forecast")
const growth = (rows: Row[]) => ((total(rows, "actual") / total(rows, "priorYear") - 1) * 100).toFixed(1)
const amount = (value: number) => "$" + Math.abs(value).toLocaleString("en-US")

const may = data.series.filter((row) => row.period === "2026-05")
const revenue = total(may, "actual")
const forecast = total(may, "forecast")
const markets = data.markets.map((market) => {
  const rows = may.filter((row) => row.marketId === market.id)
  return { ...market, revenue: total(rows, "actual"), gap: gap(rows) }
})

function mayRowsIn(regionId: string) {
  const marketIds = markets.filter((market) => market.regionId === regionId).map((market) => market.id)
  return may.filter((row) => marketIds.includes(row.marketId))
}

test("the forecast answer reports a net gain despite individual misses", () => {
  const { text, citations } = fixtureById("forecast-miss").answer
  expect(revenue - forecast).toBe(101_971)
  expect(text).toContain(`${amount(revenue - forecast)} above forecast`)
  expect(text).toContain(amount(revenue))
  expect(text).toContain(amount(forecast))
  expect(citations).toContainEqual({ period: "2026-05" })
})

test("the forecast answer cites the three largest shortfalls", () => {
  const { text, citations } = fixtureById("forecast-miss").answer
  const misses = markets.toSorted((a, b) => a.gap - b.gap).slice(0, 3)
  for (const market of misses) {
    expect(market.gap).toBeLessThan(0)
    expect(text).toContain(`${market.name} (${amount(market.gap)} below)`)
    expect(citations).toContainEqual({
      marketId: market.id,
      period: "2026-05",
    })
  }
})

test("the long summary cites May revenue, growth and forecast gap", () => {
  const { text, citations } = fixtureById("summary-long").answer
  expect(text).toContain(`${amount(revenue)}, up ${growth(may)}% year over year and ${amount(gap(may))} above forecast`)
  expect(citations).toContainEqual({ period: "2026-05" })
})

test("the long summary cites the two largest markets by revenue", () => {
  const { text, citations } = fixtureById("summary-long").answer
  const [first, second] = markets.toSorted((a, b) => b.revenue - a.revenue)
  if (!first || !second) throw new Error("Expected two markets to compare")

  expect(text).toContain(`${first.name} was the largest market at ${amount(first.revenue)}`)
  expect(text).toContain(`${second.name} followed at ${amount(second.revenue)}`)
  for (const market of [first, second]) {
    expect(citations).toContainEqual({
      marketId: market.id,
      period: "2026-05",
    })
  }
})

test.each(data.regions)("the summary cites the correct signed $name contribution", ({ id, name }) => {
  const { text, citations } = fixtureById("summary-long").answer
  const contribution = gap(mayRowsIn(id))
  const claims = text.split(/\.\s+/)
  const claim = claims.find((sentence) => sentence.includes(name))
  expect(claim).toContain(amount(contribution))
  expect(claim).toMatch(contribution > 0 ? /beat|above/ : /below|short/)
  expect(citations).toContainEqual({ regionId: id, period: "2026-05" })
})

test("the risk answer covers only the two available months of Q2", () => {
  const { text, citations } = fixtureById("at-risk").answer
  const quarter = data.series.filter((row) => row.period >= "2026-04")
  expect(text).toContain(`${amount(gap(quarter))} above forecast`)
  expect(citations.slice(0, 2)).toEqual([{ period: "2026-04" }, { period: "2026-05" }])
})

test("the risk answer attributes each flag to the May snapshot", () => {
  const { text, citations } = fixtureById("at-risk").answer
  const flagged = markets.filter((market) => market.kpis.status !== "on_track")
  const claims = text.split(". ")
  for (const market of flagged) {
    const claim = claims.find((sentence) => sentence.includes(market.name))
    expect(claim).toContain(market.kpis.status.replace("_", " "))
    expect(citations).toContainEqual({
      marketId: market.id,
      period: "2026-05",
    })
  }
})

test("the risk answer gives a verifiable shortfall without claiming to know the cause", () => {
  const { text } = fixtureById("at-risk").answer
  const shortfall = gap(may.filter((row) => row.marketId === "gb"))
  expect(shortfall).toBeLessThan(0)
  expect(text).toContain(`United Kingdom (${amount(shortfall)} below forecast)`)
  expect(text).toContain("don’t establish")
})

test.each([
  { id: "eu", name: "Europe" },
  { id: "apac", name: "APAC" },
])("the comparison uses summed dollars for $name", ({ id, name }) => {
  const { text, citations } = fixtureById("apac-vs-europe").answer
  const rows = mayRowsIn(id)
  const ratio = total(rows, "actual") / total(rows, "forecast")
  const attainment = (ratio * 100).toFixed(1)
  expect(text).toContain(`${name} grew ${growth(rows)}% year over year and reached ${attainment}% of forecast`)
  expect(citations).toContainEqual({ regionId: id, period: "2026-05" })
})

function germanyChange(productId?: string) {
  const rows = data.series.filter((row) => row.marketId === "de" && (!productId || row.productId === productId))
  const february = rows.filter((row) => row.period === "2026-02")
  const march = rows.filter((row) => row.period === "2026-03")
  return total(march, "actual") - total(february, "actual")
}

test("the Germany answer measures the decline without claiming a cause", () => {
  const { text } = fixtureById("germany-dip").answer
  expect(text).toContain(`fell ${amount(germanyChange())}`)
  for (const product of data.products) {
    expect(germanyChange(product.id), product.name).toBeLessThan(0)
  }
  expect(text).toContain(`Veltrix fell ${amount(germanyChange("veltrix"))}`)
  expect(text).toContain("cannot establish why")
})
