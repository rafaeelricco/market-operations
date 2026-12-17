import { describe, expect, test } from "vitest"
import { compact } from "@domain/format"
import type { MarketId } from "@domain/ids"
import { isFlagged, marketStatusOf } from "@domain/market-status"
import { attainmentFill, kpisModel, marketsModel, productsModel, revenueModel, topMovers, windowTotals, type Mover } from "@server/overview"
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

  test("inside one market the card counts products below forecast", () => {
    expect(kpisModel(germanyMarch).attention).toMatchObject({
      type: "products",
      count: 5,
      of: 5,
      market: "Germany",
    })
  })

  test("a single market ranks its products by growth swings", () => {
    expect(kpisModel(germanyMarch).growth.movers).toMatchObject([
      { type: "product", id: "zephyra" },
      { type: "product", id: "calyx" },
      { type: "product", id: "nuvora" },
    ])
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

  test("a small region never borrows movers from elsewhere", () => {
    const { growth } = kpisModel({
      ...mayPortfolio,
      place: { type: "region", id: "na" },
    })
    expect(growth.movers.map((mover) => mover.id)).toEqual(["ca", "us"])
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

  test("ranking needs at least two candidates", () => {
    expect(topMovers([])).toEqual([])
    expect(topMovers([mover("de", 4)])).toEqual([])
  })
})

describe("revenueModel", () => {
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
    expect(revenue.points[revenue.selectedIndex]).toMatchObject({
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
  test("only evidence uses exact product figures", () => {
    expect(productsModel(mayPortfolio).exact).toBe(false)
    expect(productsModel({ ...mayPortfolio, evidence: true }).exact).toBe(true)
  })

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
  test("the latest portfolio uses catalog status even above forecast", () => {
    const status = marketStatusOf(mayPortfolio, "at_risk", 101)
    expect(status).toEqual({ type: "snapshot", status: "at_risk" })
    expect(isFlagged(status)).toBe(true)
  })

  test("other months and filtered products use unrounded attainment", () => {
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
  test("a product filter excludes market share and snapshot status", () => {
    const markets = marketsModel({ ...mayPortfolio, product: "calyx" })
    expect(markets.snapshot).toBe(false)
    for (const row of markets.rows) {
      expect(row.status).toEqual({ type: "plan", met: row.attainment >= 100 })
      expect(row.marketShare).toBeNull()
    }
  })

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
    expect(markets.rows).toHaveLength(13)
    expect(markets.rows.find((row) => row.id === "de")).toMatchObject({
      marketShare: 8.9,
      status: { type: "snapshot", status: "off_track" },
    })
    expect(markets.rows.filter((row) => isFlagged(row.status))).toHaveLength(6)
  })

  test("attainment fill runs from 85% to 115%", () => {
    expect([80, 85, 100, 115, 130].map(attainmentFill)).toEqual([0, 0, 0.5, 1, 1])
  })
})
