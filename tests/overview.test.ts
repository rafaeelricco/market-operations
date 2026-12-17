import { describe, expect, test } from "vitest"
import { compact } from "@domain/format"
import { PERIODS, type MarketId } from "@domain/ids"
import { MONTHS } from "@domain/view"
import { isFlagged, marketStatusOf, meetsPlan } from "@domain/market-status"
import { kpisModel, marketsModel, productsModel, revenueModel, topMovers, windowTotals, type Mover } from "@server/overview"
import { germanyMarch, mayPortfolio } from "@/tests/views"

describe("kpisModel", () => {
  test("May revenue compares with April and selects the latest point", () => {
    const { revenue, sparkSelected } = kpisModel(mayPortfolio)
    expect(revenue.actual).toBe(22_850_419)
    expect(revenue.change).toEqual({
      type: "previous",
      period: "2026-04",
      delta: 765_073,
    })
    expect(revenue.spark).toHaveLength(12)
    expect(sparkSelected).toBe(11)
  })

  test("May revenue beats forecast by $101,971", () => {
    const { attainment, gap } = kpisModel(mayPortfolio).attainment
    expect(gap).toBe(101_971)
    expect(compact(gap, true)).toBe("+$102K")
    expect(attainment).toBeCloseTo(100.45, 2)
  })

  test("May growth uses prior-year revenue and ranks market movers", () => {
    const { growth, priorYear, movers } = kpisModel(mayPortfolio).growth
    expect(growth).toBeCloseTo(7.31, 2)
    expect(priorYear).toBe(21_294_644)
    expect(movers).toMatchObject([
      { type: "market", id: "cn" },
      { type: "market", id: "fr" },
      { type: "market", id: "ca" },
    ])
  })

  test("the May portfolio lists snapshot statuses worst first", () => {
    const { attention } = kpisModel(mayPortfolio)
    expect(attention).toMatchObject({
      type: "snapshot",
      count: 6,
      of: 13,
      offTrack: 2,
      atRisk: 4,
    })
    expect(attention.cells.slice(0, 3)).toEqual(["off_track", "off_track", "at_risk"])
  })

  test("filtering by product or changing the month uses plan attainment", () => {
    const veltrix = kpisModel({ ...mayPortfolio, product: "veltrix" })
    const march = kpisModel({ ...mayPortfolio, period: "2026-03" })
    expect(veltrix.attention.type).toBe("plan")
    expect(march.attention.type).toBe("plan")
  })

  test("regional movers use the selected month and product", () => {
    const { growth } = kpisModel({
      ...mayPortfolio,
      place: { type: "region", id: "eu" },
      period: "2026-03",
      product: "veltrix",
    })
    expect(growth.movers.map((mover) => mover.id)).toEqual(["de", "gb", "fr"])
    expect(growth.movers[0]?.growth).toBeCloseTo(-29.19, 2)
    expect(growth.movers[1]?.growth).toBeCloseTo(10.06, 2)
  })

  test("the first month has no previous-month change", () => {
    const { revenue } = kpisModel({ ...mayPortfolio, period: "2024-06" })
    expect(revenue.change).toEqual({ type: "first" })
  })
})

describe("topMovers", () => {
  const mover = (id: MarketId, growth: number): Mover => ({
    type: "market",
    id,
    name: id,
    growth,
  })
  test("the largest three swings keep their signs and ties keep input order", () => {
    const rows = [mover("gb", 4.02), mover("fr", -9), mover("de", 9), mover("it", -4.03)]
    expect(topMovers(rows)).toEqual([mover("fr", -9), mover("de", 9), mover("it", -4.03)])
    expect(rows.map((row) => row.id)).toEqual(["gb", "fr", "de", "it"])
  })
})

describe("revenueModel", () => {
  test.each(MONTHS)("each %i-month window identifies the selected point among its own totals", (months) => {
    for (const period of PERIODS) {
      const { points, selected } = revenueModel({ ...mayPortfolio, months, period })
      expect(selected.point.period).toBe(period)
      expect(selected.point).toBe(points[selected.index])
    }
  })

  test("monthly revenue details show exact amounts for Analyst and evidence", () => {
    expect(revenueModel(mayPortfolio).precision).toBe("compact")
    expect(revenueModel({ ...mayPortfolio, mode: "analyst" }).precision).toBe("details")
    expect(revenueModel({ ...mayPortfolio, evidence: true }).precision).toBe("exact")
  })

  test("Germany, March 2026: the selected column and window totals", () => {
    const revenue = revenueModel(germanyMarch)
    expect(revenue.scope).toBe("Germany")
    expect(revenue.points).toHaveLength(12)
    expect(revenue.points[0]?.period).toBe("2025-06")
    expect(revenue.selected.point).toMatchObject({
      period: "2026-03",
      actual: 1_211_930,
      forecast: 1_314_025,
      priorYear: 1_757_641,
      gap: -102_095,
    })
    expect(revenue.totals.actual).toBe(21_732_261)
    expect(revenue.totals.gap).toBe(-1_897_756)
  })

  test("window growth sums dollars before the ratio", () => {
    const point = {
      period: "2026-01",
      forecast: 0,
      gap: 0,
      growth: 0,
    } as const
    expect(
      windowTotals([
        { ...point, actual: 110, priorYear: 100 },
        { ...point, actual: 10, priorYear: 20 },
      ]).growth
    ).toBe(0)
  })
})

describe("productsModel", () => {
  test("shares sum to 100 and the leader fills the bar", () => {
    for (const view of [mayPortfolio, germanyMarch]) {
      const { rows } = productsModel(view)
      expect(rows.reduce((total, row) => total + row.share, 0)).toBeCloseTo(100, 9)
      expect(rows[0]?.bar).toBe(100)
      const revenues = rows.map((row) => row.actual)
      expect(revenues).toEqual(revenues.toSorted((a, b) => b - a))
    }
  })
})

describe("marketStatusOf", () => {
  test("meeting plan leaves a flagged snapshot status intact", () => {
    expect(meetsPlan(100)).toBe(true)
    const status = marketStatusOf(mayPortfolio, "off_track", 100)
    expect(status).toEqual({ type: "snapshot", status: "off_track" })
    expect(isFlagged(status)).toBe(true)
  })

  test("historical months and filtered products use unrounded attainment", () => {
    const calyx = { ...mayPortfolio, product: "calyx" } as const
    for (const scope of [germanyMarch, calyx]) {
      const below = marketStatusOf(scope, "on_track", 99.99)
      const met = marketStatusOf(scope, "off_track", 100)
      expect(below).toEqual({ type: "plan", met: false })
      expect(isFlagged(below)).toBe(true)
      expect(met).toEqual({ type: "plan", met: true })
      expect(isFlagged(met)).toBe(false)
    }
  })
})

describe("marketsModel", () => {
  test("a selected market lists its region's peers against plan outside the snapshot", () => {
    const markets = marketsModel(germanyMarch)
    expect(markets.title).toBe("Europe markets")
    expect(markets.selected).toBe("de")
    expect(markets.snapshot).toBe(false)
    expect(markets.rows.map((row) => row.id)).toEqual(["de", "gb", "fr", "it", "es"])
    for (const row of markets.rows) {
      expect(row.marketShare).toBeNull()
      expect(row.spark).toHaveLength(12)
    }
    expect(markets.rows.find((row) => row.id === "es")).toMatchObject({
      status: { type: "plan", met: true },
    })
  })

  test("the May 2026 snapshot carries status and market share", () => {
    const markets = marketsModel(mayPortfolio)
    expect(markets.snapshot).toBe(true)
    expect(markets.rows).toHaveLength(13)
    expect(markets.rows.find((row) => row.id === "de")).toMatchObject({
      marketShare: 8.9,
      status: { type: "snapshot", status: "off_track" },
    })
    expect(markets.rows.filter((row) => isFlagged(row.status))).toHaveLength(6)
  })

  test("a filtered product in the latest month uses plan rows throughout", () => {
    const markets = marketsModel({ ...mayPortfolio, product: "veltrix" })
    expect(markets.snapshot).toBe(false)
    for (const row of markets.rows) {
      expect(row.status).toEqual({ type: "plan", met: row.attainment >= 100 })
      expect(row.marketShare).toBeNull()
    }
  })
})
