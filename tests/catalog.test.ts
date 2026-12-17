import { expect, test } from "vitest"
import data from "@/data.json"
import { attentionMarketsOf, marketsOf, productsOf, regionsOf } from "@domain/catalog"
import { catalog, catalogFrom } from "@server/catalog"
import { snapshotsAt } from "@server/metrics"
import { CURRENCY } from "@domain/format"
import { LATEST_PERIOD, MARKET_IDS, PERIODS, PRODUCT_IDS, REGION_IDS } from "@domain/ids"

test("the literal id lists match data.json in order", () => {
  expect(MARKET_IDS).toEqual(data.markets.map((m) => m.id))
  expect(REGION_IDS).toEqual(data.regions.map((r) => r.id))
  expect(PRODUCT_IDS).toEqual(data.products.map((p) => p.id))
  expect(PERIODS).toEqual(data.meta.periods)
  expect(LATEST_PERIOD).toBe(data.meta.latestPeriod)
  expect(CURRENCY).toBe(data.meta.currency)
})

test("ordered catalog lists match the dataset even when the indexes were built in reverse", () => {
  const { catalog } = catalogFrom({
    markets: data.markets.toReversed(),
    regions: data.regions.toReversed(),
    products: data.products.toReversed(),
  })
  expect(marketsOf(catalog).map(({ id }) => id)).toEqual(data.markets.map(({ id }) => id))
  expect(regionsOf(catalog)).toEqual(data.regions)
  expect(productsOf(catalog)).toEqual(data.products)
})

test("the catalog rejects missing and duplicate markets", () => {
  const rows = data.markets
  expect(() => catalogFrom({ ...data, markets: rows.slice(1) })).toThrow(/data.json: missing/)
  const duplicate = [...rows.slice(0, 1), ...rows.slice(0, -1)]
  expect(() => catalogFrom({ ...data, markets: duplicate })).toThrow(/data.json: duplicate/)
})

test("a market must reference a known region", () => {
  const markets = data.markets.map((market) => ({ ...market, regionId: "xx" }))
  expect(() => catalogFrom({ ...data, markets })).toThrow('unknown region "xx"')
})

test("zero is a valid snapshot share", () => {
  const markets = data.markets.map((market) => ({
    ...market,
    kpis: { ...market.kpis, sharePct: 0 },
  }))
  expect(catalogFrom({ ...data, markets }).shares.de).toBe(0)
})

test("the catalog carries the snapshot status and the Germany anomaly", () => {
  const counts = Object.groupBy(marketsOf(catalog), (m) => m.status)
  expect(counts.off_track?.map((m) => m.id)).toEqual(["de", "es"])
  expect(counts.at_risk?.map((m) => m.id)).toEqual(["gb", "fr", "it", "br"])
  expect(catalog.markets.de.anomaly?.period).toBe("2026-03")
})

test("attention excludes on-track markets and orders by severity then gap", () => {
  const snapshots = snapshotsAt(LATEST_PERIOD)
  const rows = attentionMarketsOf(catalog, snapshots)
  expect(rows.map(({ market }) => market.id)).toEqual(["de", "es", "gb", "it", "fr", "br"])
  expect(rows.map(({ snapshot }) => snapshot.id)).toEqual(rows.map(({ market }) => market.id))
  expect(snapshots.map(({ id }) => id)).toEqual(MARKET_IDS)
})
