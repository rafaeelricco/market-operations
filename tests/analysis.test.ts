import { describe, expect, test } from "vitest"
import { bridgeModel, heatmapModel, mapModel, radarModel, rankOf, recordModel } from "@server/analysis"
import { MARKET_IDS, PERIODS } from "@domain/ids"
import { catalog } from "@server/catalog"
import { radarSelection, type View } from "@domain/view"
import { germanyMarch, mayPortfolio } from "@/tests/views"

const portfolio: View = { ...mayPortfolio, mode: "analyst" }
const germany: View = { ...germanyMarch, mode: "analyst" }

describe("recordModel", () => {
  test("Germany in March 2026 compares against plan, last year and February", () => {
    expect(recordModel(germany)).toEqual({
      scopeName: "Germany",
      period: "2026-03",
      actual: 1_211_930,
      forecast: 1_314_025,
      gap: -102_095,
      priorYear: 1_757_641,
      units: 5524,
      growth: expect.closeTo((1_211_930 / 1_757_641 - 1) * 100, 6),
      attainment: expect.closeTo((1_211_930 / 1_314_025) * 100, 6),
      status: null,
      previous: {
        period: "2026-02",
        change: -452_949,
        changePct: expect.closeTo((1_211_930 / 1_664_879 - 1) * 100, 6),
      },
      rows: 5,
    })
  })

  test("only a latest market record covering all products carries a status", () => {
    const germanyMay = { ...portfolio, place: germany.place }
    expect(recordModel(germanyMay).status).toBe("off_track")
    const veltrix = recordModel({ ...germanyMay, product: "veltrix" })
    expect(veltrix.status).toBeNull()
    expect(recordModel(portfolio).status).toBeNull()
  })

  test("the first month has no previous record", () => {
    const first = recordModel({ ...germany, period: PERIODS[0] })
    expect(first.previous).toBeNull()
  })

  test("provenance counts markets in place × products in scope", () => {
    expect(recordModel(portfolio).rows).toBe(13 * 5)
    expect(
      recordModel({
        ...portfolio,
        place: { type: "region", id: "eu" },
        product: "veltrix",
      }).rows
    ).toBe(5)
  })
})

describe("bridgeModel", () => {
  test("Germany, February → March 2026 reconciles and Veltrix moves most", () => {
    const model = bridgeModel({ ...germany, product: "nuvora" })
    if (model.type !== "bridge") throw new Error("expected a bridge")
    expect(model.start).toMatchObject({
      period: "2026-02",
      value: 1_664_879,
    })
    expect(model.end).toMatchObject({ period: "2026-03", value: 1_211_930 })
    expect(model.steps).toHaveLength(5)
    let revenue = model.start.value
    for (const step of model.steps) {
      expect(step.from).toBe(revenue)
      revenue += step.delta
      expect(step.to).toBe(revenue)
      expect(model.floor).toBeLessThan(Math.min(step.from, step.to))
    }
    expect(revenue).toBe(model.end.value)
    expect(model.product).toBe("nuvora")
    expect(model.caption).toMatch(/Veltrix moved most\./)
    expect(model.ceil).toBeGreaterThan(model.start.value)
  })
})

describe("heatmapModel", () => {
  test("one cell per market and month in the window, grouped by region", () => {
    const model = heatmapModel(portfolio)
    expect(model.periods).toHaveLength(12)
    const rows = model.groups.flatMap((g) => g.rows)
    expect(rows.map((r) => r.id).sort()).toEqual([...MARKET_IDS].sort())
    for (const row of rows) {
      expect(
        row.cells.map((cell) => cell.period),
        row.id
      ).toEqual(model.periods)
    }
    expect(model.groups.map((g) => g.id)).toEqual(["na", "eu", "apac", "latam"])
  })

  test("Germany March gap in points", () => {
    const rows = heatmapModel(germany).groups.flatMap((group) => group.rows)
    const row = rows.find((market) => market.id === "de")
    const march = row?.cells.find((cell) => cell.period === "2026-03")
    expect(march?.gap).toBeCloseTo((1_211_930 / 1_314_025) * 100 - 100, 6)
    expect(march?.step).toBe(0)
  })

  test("a region and a market within it show the same regional peers", () => {
    const region = heatmapModel({
      ...portfolio,
      place: { type: "region", id: "apac" },
    })
    const market = heatmapModel({
      ...portfolio,
      place: { type: "market", id: "jp" },
    })
    expect(region.groups.map((group) => group.id)).toEqual(["apac"])
    expect(region.groups[0]?.rows.map((row) => row.id)).toEqual(["jp", "cn", "in", "au"])
    expect(region.selected).toBeNull()
    expect(market.groups).toEqual(region.groups)
    expect(market.selected).toBe("jp")
  })
})

describe("radarModel", () => {
  const snapshotModel = (view: View) => {
    const model = radarModel(view)
    if (!model.snapshot) throw new Error("Expected the latest all-product snapshot")
    return model
  }
  const markets = MARKET_IDS.map((id) => snapshotModel({ ...portfolio, place: { type: "market", id } }).primary)

  test("ranks every market within 1..13 on every axis", () => {
    const model = snapshotModel(portfolio)
    expect(model.axes).toEqual(["revenue", "growth", "attainment", "units", "marketShare"])
    expect(markets.map(({ id }) => id)).toEqual(MARKET_IDS)
    for (const axis of model.axes) {
      const scores = markets.map((market) => market.scores[axis])
      expect(scores.map((score) => score.rank)).toContain(1)
      for (const { rank, reach } of scores) {
        expect(rank).toBeGreaterThanOrEqual(1)
        expect(rank).toBeLessThanOrEqual(13)
        expect(reach).toBeGreaterThanOrEqual(0.25)
        expect(reach).toBeLessThanOrEqual(1)
      }
    }
  })

  test("market share is the snapshot figure, ranked among all markets independently of revenue", () => {
    const shares = Object.fromEntries(markets.map(({ id, scores }) => [id, scores.marketShare]))
    expect(shares.cn).toEqual({ value: 37.2, rank: 1, reach: 1 })
    expect(shares.jp).toMatchObject({ value: 26.1, rank: 5 })
    expect(shares.de).toMatchObject({ value: 8.9, rank: 12 })
    expect(shares.us).toEqual({ value: 8.8, rank: 13, reach: 0.25 })
    expect(markets.filter(({ scores }) => scores.marketShare.rank !== scores.revenue.rank).length).toBeGreaterThan(0)
  })

  test("an earlier month or a product filter drops the market share axis and its scores", () => {
    const views: View[] = [
      { ...portfolio, period: "2026-03" },
      { ...portfolio, product: "veltrix" },
    ]
    for (const view of views) {
      const model = radarModel({ ...view, compare2: "gb" })
      expect(model.snapshot).toBe(false)
      expect(model.axes).toEqual(["revenue", "growth", "attainment", "units"])
      for (const market of [model.primary, model.comparison, model.third]) {
        expect(Object.keys(market?.scores ?? {})).toEqual(model.axes)
      }
    }
  })

  test("the remaining axes rank the selected month, not the snapshot", () => {
    const march = radarModel({ ...germany, compare: "jp" })
    expect(march.period).toBe("2026-03")
    expect(march.primary.scores.revenue).toMatchObject({ value: 1_211_930, rank: 8 })
  })

  test("ties share a rank", () => {
    const values = [5, 9, 9, 1]
    expect(values.map((value) => rankOf(value, values))).toEqual([3, 1, 1, 4])
  })

  test("regional defaults follow catalog order and allow cross-region comparisons", () => {
    const place = { type: "region", id: "latam" } as const
    const defaults = { place, compare: null, compare2: null }
    expect(radarSelection(defaults, catalog.markets)).toEqual({
      primary: "br",
      comparison: "mx",
      third: null,
    })
    expect(radarSelection({ ...defaults, compare: "br", compare2: "mx" }, catalog.markets)).toEqual({ primary: "br", comparison: "mx", third: null })
    const model = snapshotModel({
      ...portfolio,
      place,
      compare: "jp",
      compare2: "us",
    })
    expect([model.primary.id, model.comparison.id, model.third?.id]).toEqual(["br", "jp", "us"])
    expect(model.choices).toStrictEqual(MARKET_IDS.map((id) => ({ id, name: catalog.markets[id].name })))
    expect(model).not.toHaveProperty("markets")
    expect(model.third).toEqual(markets.find((m) => m.id === "us"))
  })

  test("the third market must differ from both resolved markets", () => {
    expect(radarModel(portfolio).third).toBeNull()
    expect(radarModel({ ...portfolio, compare2: "de" }).third).toBeNull()
    expect(radarModel({ ...portfolio, compare2: "cn" }).third).toBeNull()
    expect(
      radarModel({
        ...portfolio,
        place: { type: "market", id: "cn" },
        compare: "cn",
        compare2: "us",
      }).third
    ).toBeNull()
  })
})

describe("mapModel", () => {
  test("the latest all-product map uses the snapshot status", () => {
    const model = mapModel(portfolio)
    expect(model.backgroundIds).toEqual([])
    expect(model.list).toHaveLength(13)
    expect(model.snapshot).toBe(true)
    expect(model.list.find((m) => m.id === "es")?.status).toEqual({
      type: "snapshot",
      status: "off_track",
    })
  })

  test("the March map compares Spain with its March forecast", () => {
    const model = mapModel(germany)
    const spain = model.list.find((m) => m.id === "es")
    expect(model.snapshot).toBe(false)
    expect(spain?.value).toBeCloseTo(104.8, 1)
    expect(spain?.status).toEqual({ type: "plan", met: true })
  })

  test("a product's plan depends on attainment even when showing growth", () => {
    const model = mapModel({
      ...portfolio,
      product: "veltrix",
      metric: "growth",
    })
    const spain = model.list.find((m) => m.id === "es")
    expect(model.snapshot).toBe(false)
    expect(spain?.value).toBeLessThan(0)
    expect(spain?.status).toEqual({ type: "plan", met: true })
    expect(model.list.find((m) => m.id === "de")?.status).toEqual({
      type: "plan",
      met: false,
    })
  })

  test("a market frames its region and keeps its neighbours on the scale", () => {
    const model = mapModel(germany)
    expect(model.frame).toBe("eu")
    expect(model.frameName).toBe("Europe")
    expect(model.selected).toBe("de")
    expect(model.list.map((m) => m.id).sort()).toEqual(["de", "es", "fr", "gb", "it"])
    const values = model.list.map((market) => market.value)
    expect(values).toEqual(values.toSorted((a, b) => a - b))
    expect(model.backgroundIds).toEqual(["us", "ca", "jp", "cn", "in", "au", "br", "mx"])
    expect([...model.list.map(({ id }) => id), ...model.backgroundIds].sort()).toEqual([...MARKET_IDS].sort())
    const europe = mapModel({ ...germany, place: { type: "region", id: "eu" } })
    expect(europe.list).toEqual(model.list)
    expect(europe.backgroundIds).toEqual(model.backgroundIds)
  })
})
