/*
The server index of monthly sales totals by place and product.

    data.series
        |-- 1. totalsFrom --> validate each fact and sum unrounded dollars and units for each scope
        +--> 2. metricsOf --> gap, growth and attainment from the totals

Every market, product and month combination must occur exactly once.
Product changes return `null` when the selected month has no predecessor.
*/

export {
  type MonthlyMetrics,
  totalsFrom,
  metricsOf,
  monthlyMetricsOf,
  membersOf,
  productChanges,
  snapshotsAt,
};

import "server-only";
import type { Catalog, MarketSnapshot } from "@domain/catalog";
import data from "@/data.json";
import { catalog, marketsOf, productsOf } from "@server/catalog";
import {
  MARKET_IDS,
  PERIODS,
  PRODUCT_IDS,
  expectId,
  isMarketId,
  isPeriod,
  isProductId,
  previousPeriod,
  type MarketId,
  type Period,
  type ProductId,
  type RegionId,
} from "@domain/ids";
import type { Place, Scope } from "@domain/view";

type Totals = {
  actual: number;
  forecast: number;
  priorYear: number;
  units: number;
};
type MonthlyMetrics = Totals & {
  period: Period;
  gap: number;
  growth: number;
  attainment: number;
};

type PlaceKey = "" | MarketId | RegionId;
const keyOf = (
  period: Period,
  place: PlaceKey,
  product: ProductId | "",
): string => `${period}/${place}/${product}`;
const placeKey = (place: Place): PlaceKey =>
  place.type === "portfolio" ? "" : place.id;

type Fact = (typeof data.series)[number];

function totalsFrom(
  rows: readonly Fact[],
  { markets }: Pick<Catalog, "markets">,
): ReadonlyMap<string, Totals> {
  const totals = new Map<string, Totals>();
  for (const row of rows) {
    const market = markets[expectId(row.marketId, isMarketId, "market")];
    const period = expectId(row.period, isPeriod, "period");
    const product = expectId(row.productId, isProductId, "product");
    const key = keyOf(period, market.id, product);
    if (totals.has(key)) throw new Error(`data.json: duplicate fact ${key}`);
    for (const place of ["", market.regionId, market.id] as const) {
      for (const selection of ["", product] as const) {
        const id = keyOf(period, place, selection);
        totals.set(id, sumOf(totals.get(id) ?? ZERO, row));
      }
    }
  }
  const expected = MARKET_IDS.length * PRODUCT_IDS.length * PERIODS.length;
  if (rows.length !== expected)
    throw new Error(
      `data.json: missing facts, expected ${expected}, found ${rows.length}`,
    );
  return totals;
}

const ZERO: Totals = { actual: 0, forecast: 0, priorYear: 0, units: 0 };

const sumOf = (total: Totals, row: Totals): Totals => ({
  actual: total.actual + row.actual,
  forecast: total.forecast + row.forecast,
  priorYear: total.priorYear + row.priorYear,
  units: total.units + row.units,
});

const totals = totalsFrom(data.series, catalog);

const metricsOf = ({ place, product, period }: Scope): MonthlyMetrics => {
  const key = keyOf(period, placeKey(place), product ?? "");
  const total = totals.get(key);
  if (!total) throw new Error(`No rows for ${key}`);
  return {
    ...total,
    period,
    gap: total.actual - total.forecast,
    growth: (total.actual / total.priorYear - 1) * 100,
    attainment: (total.actual / total.forecast) * 100,
  };
};

const monthlyMetricsOf = (
  scope: Omit<Scope, "period">,
  periods: readonly Period[],
): MonthlyMetrics[] => periods.map((period) => metricsOf({ ...scope, period }));

const membersOf = (place: Place): MarketId[] =>
  marketsOf(catalog)
    .filter(
      (m) =>
        place.type === "portfolio" ||
        m.id === place.id ||
        m.regionId === place.id,
    )
    .map((m) => m.id);

type ProductChange = {
  id: ProductId;
  name: string;
  previous: number;
  current: number;
  delta: number;
};

const productChanges = (
  scope: Scope,
): { previous: Period; rows: ProductChange[] } | null => {
  const previous = previousPeriod(scope.period);
  if (!previous) return null;
  const rows = productsOf(catalog)
    .map(({ id, name }) => {
      const productScope = { ...scope, product: id };
      const current = metricsOf(productScope).actual;
      const before = metricsOf({ ...productScope, period: previous }).actual;
      return { id, name, previous: before, current, delta: current - before };
    })
    .sort((a, b) => a.delta - b.delta);
  return { previous, rows };
};

const snapshotsAt = (period: Period): MarketSnapshot[] =>
  marketsOf(catalog).map(({ id, name, regionId }) => {
    const { attainment, growth, gap } = metricsOf({
      place: { type: "market", id },
      product: null,
      period,
    });
    return { id, name, regionId, attainment, growth, gap };
  });
