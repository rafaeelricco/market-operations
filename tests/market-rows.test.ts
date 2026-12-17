import { describe, expect, test } from "vitest"
import type { MarketShow } from "@domain/view"
import { nextMarketSort, visibleRows, type MarketRow } from "@desk/market-rows"

const row = (id: MarketRow["id"], name: string, gap: number): Extract<MarketRow, { marketShare: null }> => ({
  id,
  name,
  iso2: id.toUpperCase(),
  regionId: "eu",
  actual: 1000 + gap,
  forecast: 1000,
  gap,
  priorYear: 900,
  growth: 0,
  attainment: 100 + gap / 10,
  units: 10,
  marketShare: null,
  trend: null,
  bar: null,
  status: { type: "plan", met: gap >= 0 },
})
const france = row("fr", "France", -10)
const spain = row("es", "Spain", 20)
const germany = row("de", "Germany", -50)
const plan = { snapshot: false as const, rows: [france, spain, germany] }
const status = { type: "snapshot", status: "on_track" } as const
const snapshot = {
  snapshot: true as const,
  rows: [
    { ...france, status, marketShare: 2 },
    { ...spain, status, marketShare: 4 },
    { ...germany, status, marketShare: 0 },
  ],
}

const all = { dense: true, show: "All", query: "", sort: null } as const
const defaultSort = { key: "gap", direction: "ascending" } as const

const ids = (markets: MarketRow[]) => markets.map((market) => market.id)

describe("visibleRows", () => {
  const matches = (query: string, show: MarketShow = "All") => ids(visibleRows(plan, { ...all, show, query }).rows)

  test("the watchlist keeps flagged markets, worst gap first", () => {
    expect(matches("", "Watchlist")).toEqual(["de", "fr"])
    expect(matches("spain", "Watchlist")).toEqual([])
  })

  test("search ignores case and surrounding spaces in market names", () => {
    expect(matches(" spa ")).toEqual(["es"])
  })

  test("sorting by name or gap leaves the input order intact", () => {
    const byName = { key: "name", direction: "ascending" } as const
    const byGap = { key: "gap", direction: "descending" } as const
    expect(ids(visibleRows(plan, { ...all, sort: byName }).rows)).toEqual(["fr", "de", "es"])
    expect(ids(visibleRows(plan, { ...all, sort: byGap }).rows)).toEqual(["es", "fr", "de"])
    expect(plan.rows).toEqual([france, spain, germany])
  })
})

describe("nextMarketSort", () => {
  test("the same header flips; a new one starts A–Z for names, largest first for figures", () => {
    expect(nextMarketSort(defaultSort, "gap")).toEqual({
      key: "gap",
      direction: "descending",
    })
    expect(nextMarketSort(defaultSort, "name")).toEqual({
      key: "name",
      direction: "ascending",
    })
    expect(nextMarketSort(defaultSort, "actual")).toEqual({
      key: "actual",
      direction: "descending",
    })
  })
})

describe("visible market columns", () => {
  const requested = nextMarketSort(defaultSort, "marketShare")

  test("share sorting follows the column and preserves a measured zero", () => {
    const { columns, rows, sort } = visibleRows(snapshot, { ...all, sort: requested })
    expect(columns).toContain("marketShare")
    expect(sort).toEqual(requested)
    expect(ids(rows)).toEqual(["es", "fr", "de"])
    expect(rows.at(-1)?.marketShare).toBe(0)
  })

  test("a hidden market share column falls back to gap sorting", () => {
    for (const table of [visibleRows(plan, { ...all, sort: requested }), visibleRows(snapshot, { ...all, dense: false, sort: requested })]) {
      expect(table.columns).not.toContain("marketShare")
      expect(table.sort).toEqual(defaultSort)
      expect(ids(table.rows)).toEqual(["de", "fr", "es"])
    }
  })

  test("compact rows ignore a requested sort on hidden units", () => {
    const table = visibleRows(plan, { ...all, dense: false, sort: nextMarketSort(defaultSort, "units") })
    expect(table.columns).not.toContain("units")
    expect(table.sort).toEqual(defaultSort)
    expect(ids(table.rows)).toEqual(["de", "fr", "es"])
  })
})
