/*
Server models for the overview cards, revenue chart and product and market tables.

    View
        |-- kpisModel     --> selected month, largest year-over-year moves and twelve-month trends
        |-- revenueModel  --> visible months and totals for the full window
        |-- productsModel --> product shares within the selected place
        +--> marketsModel --> markets in scope or peers of the selected market

Growth uses the ratio of summed dollars. Snapshot status and market share apply only to the latest
month across all products.
*/

export {
  type Mover,
  type RevenueChange,
  type Attention,
  type KpisModel,
  type RevenuePoint,
  type RevenueModel,
  type ProductsModel,
  type MarketRow,
  type MarketsModel,
  topMovers,
  kpisModel,
  windowTotals,
  revenueModel,
  productsModel,
  attainmentFill,
  marketsModel,
};

import "server-only";
import { placeNameOf, scopeNameOf } from "@domain/catalog";
import { catalog, productsOf, snapshotShare } from "@server/catalog";
import {
  PERIODS,
  previousPeriod,
  type MarketId,
  type Period,
  type ProductId,
  type RegionId,
  type Status,
} from "@domain/ids";
import {
  hasSnapshot,
  marketStatusOf,
  type MarketStatus,
} from "@domain/market-status";
import {
  membersOf,
  metricsOf,
  monthlyMetricsOf,
  type MonthlyMetrics,
} from "@server/metrics";
import {
  monthWindow,
  windowPeriods,
  type Place,
  type View,
} from "@domain/view";

const marketPlace = (id: MarketId): Place => ({ type: "market", id });

const sparkPeriods = (period: Period): Period[] => {
  const { start } = monthWindow(period, 12, null);
  return PERIODS.slice(start, start + 12);
};

const SEVERITY: Record<Status, number> = {
  off_track: 0,
  at_risk: 1,
  on_track: 2,
};
const bySeverity = (cells: readonly Status[]): Status[] =>
  [...cells].sort((a, b) => SEVERITY[a] - SEVERITY[b]);

type Mover =
  | { type: "market"; id: MarketId; name: string; growth: number }
  | { type: "product"; id: ProductId; name: string; growth: number };

type RevenueChange =
  { type: "previous"; period: Period; delta: number } | { type: "first" };

type Attention =
  | {
      type: "products";
      count: number;
      of: number;
      market: string;
      cells: Status[];
    }
  | {
      type: "snapshot";
      count: number;
      of: number;
      offTrack: number;
      atRisk: number;
      cells: Status[];
    }
  | {
      type: "plan";
      count: number;
      of: number;
      period: Period;
      cells: Status[];
    };

type KpisModel = {
  scope: string;
  period: Period;
  sparkSelected: number;
  revenue: { actual: number; change: RevenueChange; spark: number[] };
  attainment: { attainment: number; gap: number; spark: number[] };
  growth: {
    growth: number;
    priorYear: number;
    movers: Mover[];
    spark: number[];
  };
  attention: Attention;
};

const topMovers = (movers: readonly Mover[]): Mover[] => {
  if (movers.length < 2) return [];
  return [...movers]
    .sort((a, b) => Math.abs(b.growth) - Math.abs(a.growth))
    .slice(0, 3);
};

const moversOf = (view: View): Mover[] =>
  view.place.type === "market"
    ? productsOf(catalog).map(({ id, name }) => ({
        type: "product",
        id,
        name,
        growth: metricsOf({ ...view, product: id }).growth,
      }))
    : membersOf(view.place).map((id) => ({
        type: "market",
        id,
        name: catalog.markets[id].name,
        growth: metricsOf({ ...view, place: marketPlace(id) }).growth,
      }));

const planCell = (attainment: number): Status =>
  attainment < 100 ? "off_track" : "on_track";

const attentionOf = (view: View): Attention => {
  if (view.place.type === "market") {
    const cells = productsOf(catalog).map(({ id }) =>
      planCell(metricsOf({ ...view, product: id }).attainment),
    );
    const count = cells.filter((cell) => cell !== "on_track").length;
    return {
      type: "products",
      count,
      of: cells.length,
      market: catalog.markets[view.place.id].name,
      cells: bySeverity(cells),
    };
  }
  const members = membersOf(view.place);
  if (hasSnapshot(view)) {
    const cells = members.map((id) => catalog.markets[id].status);
    const offTrack = cells.filter((cell) => cell === "off_track").length;
    const atRisk = cells.filter((cell) => cell === "at_risk").length;
    return {
      type: "snapshot",
      count: offTrack + atRisk,
      of: members.length,
      offTrack,
      atRisk,
      cells: bySeverity(cells),
    };
  }
  const cells = members.map((id) =>
    planCell(metricsOf({ ...view, place: marketPlace(id) }).attainment),
  );
  const count = cells.filter((cell) => cell !== "on_track").length;
  return {
    type: "plan",
    count,
    of: members.length,
    period: view.period,
    cells: bySeverity(cells),
  };
};

const revenueChange = (view: View, actual: number): RevenueChange => {
  const before = previousPeriod(view.period);
  return before
    ? {
        type: "previous",
        period: before,
        delta: actual - metricsOf({ ...view, period: before }).actual,
      }
    : { type: "first" };
};

const kpisModel = (view: View): KpisModel => {
  const selected = metricsOf(view);
  const periods = sparkPeriods(view.period);
  const months = monthlyMetricsOf(view, periods);
  return {
    scope: scopeNameOf(view, catalog),
    period: view.period,
    sparkSelected: periods.indexOf(view.period),
    revenue: {
      actual: selected.actual,
      change: revenueChange(view, selected.actual),
      spark: months.map((month) => month.actual),
    },
    attainment: {
      attainment: selected.attainment,
      gap: selected.gap,
      spark: months.map((month) => month.attainment),
    },
    growth: {
      growth: selected.growth,
      priorYear: selected.priorYear,
      movers: topMovers(moversOf(view)),
      spark: months.map((month) => month.growth),
    },
    attention: attentionOf(view),
  };
};

type RevenuePoint = Pick<
  MonthlyMetrics,
  "period" | "actual" | "forecast" | "priorYear" | "gap" | "growth"
>;

type WindowTotals = { actual: number; gap: number; growth: number };

type RevenueModel = {
  scope: string;
  months: View["months"];
  exact: boolean;
  points: RevenuePoint[];
  selectedIndex: number;
  totals: WindowTotals;
};

const windowTotals = (points: readonly RevenuePoint[]): WindowTotals => {
  const sum = (key: "actual" | "forecast" | "priorYear") =>
    points.reduce((total, point) => total + point[key], 0);
  const actual = sum("actual");
  return {
    actual,
    gap: actual - sum("forecast"),
    growth: (actual / sum("priorYear") - 1) * 100,
  };
};

const revenueModel = (view: View): RevenueModel => {
  const periods = windowPeriods(view);
  const points = monthlyMetricsOf(view, periods).map(
    ({ period, actual, forecast, priorYear, gap, growth }) => ({
      period,
      actual,
      forecast,
      priorYear,
      gap,
      growth,
    }),
  );
  return {
    scope: scopeNameOf(view, catalog),
    months: view.months,
    exact: view.evidence,
    points,
    selectedIndex: periods.indexOf(view.period),
    totals: windowTotals(points),
  };
};

type ProductRow = {
  id: ProductId;
  name: string;
  actual: number;
  gap: number;
  growth: number;
  share: number;
  bar: number;
};

type ProductsModel = {
  place: string;
  period: Period;
  exact: boolean;
  selected: ProductId | null;
  rows: ProductRow[];
};

const productsModel = (view: View): ProductsModel => {
  const total = metricsOf({ ...view, product: null }).actual;
  const sorted = productsOf(catalog)
    .map(({ id, name }) => ({
      id,
      name,
      metrics: metricsOf({ ...view, product: id }),
    }))
    .sort((a, b) => b.metrics.actual - a.metrics.actual);
  const top = sorted[0]?.metrics.actual ?? 0;
  return {
    place: placeNameOf(view.place, catalog),
    period: view.period,
    exact: view.evidence,
    selected: view.product,
    rows: sorted.map(({ id, name, metrics }) => ({
      id,
      name,
      actual: metrics.actual,
      gap: metrics.gap,
      growth: metrics.growth,
      share: total === 0 ? 0 : (metrics.actual / total) * 100,
      bar: top === 0 ? 0 : (metrics.actual / top) * 100,
    })),
  };
};

type MarketRow = {
  id: MarketId;
  name: string;
  iso2: string;
  regionId: RegionId;
  actual: number;
  forecast: number;
  gap: number;
  priorYear: number;
  growth: number;
  attainment: number;
  units: number;
  fill: number;
  spark: number[];
} & (
  | { status: Extract<MarketStatus, { type: "snapshot" }>; marketShare: number }
  | { status: Extract<MarketStatus, { type: "plan" }>; marketShare: null }
);

type MarketsModel = {
  title: string;
  period: Period;
  snapshot: boolean;
  selected: MarketId | null;
  sparkSelected: number;
  rows: MarketRow[];
};

const attainmentFill = (attainment: number): number =>
  Math.min(1, Math.max(0, (attainment - 85) / 30));

const marketRow = (
  view: View,
  id: MarketId,
  periods: readonly Period[],
): MarketRow => {
  const place = marketPlace(id);
  const metrics = metricsOf({ ...view, place });
  const market = catalog.markets[id];
  const status = marketStatusOf(view, market.status, metrics.attainment);
  const row = {
    id,
    name: market.name,
    iso2: market.iso2,
    regionId: market.regionId,
    actual: metrics.actual,
    forecast: metrics.forecast,
    gap: metrics.gap,
    priorYear: metrics.priorYear,
    growth: metrics.growth,
    attainment: metrics.attainment,
    units: metrics.units,
    fill: attainmentFill(metrics.attainment),
    spark: monthlyMetricsOf({ ...view, place }, periods).map((p) => p.actual),
  };
  return status.type === "snapshot"
    ? { ...row, status, marketShare: snapshotShare(id) }
    : { ...row, status, marketShare: null };
};

const marketsModel = (view: View): MarketsModel => {
  const periods = sparkPeriods(view.period);
  const selected = view.place.type === "market" ? view.place.id : null;
  const scope: Place = selected
    ? { type: "region", id: catalog.markets[selected].regionId }
    : view.place;
  return {
    title: selected ? `${placeNameOf(scope, catalog)} markets` : "Markets",
    period: view.period,
    snapshot: hasSnapshot(view),
    selected,
    sparkSelected: periods.indexOf(view.period),
    rows: membersOf(scope).map((id) => marketRow(view, id, periods)),
  };
};
