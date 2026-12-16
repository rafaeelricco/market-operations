/*
Server models for the map, market comparisons and the sales records behind a citation.

    View
        |-- map     --> selected market and its regional peers
        |-- radar   --> two or three markets ranked against the portfolio, with ties sharing a rank
        |-- heatmap --> forecast gaps in percentage points for the same markets as the map
        +--> record --> figures for the exact scope

The bridge explains the change across all products in the selected place.
The first month has no previous record to compare or bridge from.
*/

export {
  type FrameId,
  type MapMarket,
  type MapModel,
  type RadarAxis,
  type RadarMarket,
  type RadarModel,
  type HeatRow,
  type HeatmapModel,
  type RecordModel,
  type BridgeStep,
  type BridgeTotal,
  type BridgeModel,
  frameIdOf,
  mapModel,
  ranksOf,
  radarPair,
  radarModel,
  heatmapModel,
  recordModel,
  bridgeAxis,
  bridgeModel,
  bridgeCaption,
};

import "server-only";
import { scopeNameOf } from "@domain/catalog";
import { catalog, marketsOf, productsOf, regionsOf } from "@server/catalog";
import { dollars } from "@domain/format";
import {
  hasSnapshot,
  marketStatusOf,
  type MarketStatus,
} from "@domain/market-status";
import { heatStep, mapBin, type HeatStep, type MapBin } from "@domain/scales";
import {
  MARKET_IDS,
  previousPeriod,
  type MarketId,
  type Period,
  type ProductId,
  type RegionId,
  type Status,
} from "@domain/ids";
import { membersOf, metricsOf, productChanges } from "@server/metrics";
import {
  PORTFOLIO,
  windowPeriods,
  type Metric,
  type Place,
  type Scope,
  type View,
} from "@domain/view";

type FrameId = "world" | RegionId;

const frameIdOf = (
  place: Place,
  regionOf: (id: MarketId) => RegionId,
): FrameId => {
  switch (place.type) {
    case "portfolio":
      return "world";
    case "region":
      return place.id;
    case "market":
      return regionOf(place.id);
    default:
      return place satisfies never;
  }
};

const marketPlace = (id: MarketId): Place => ({ type: "market", id });
const selectedMarket = (place: Place): MarketId | null =>
  place.type === "market" ? place.id : null;
const regionOf = (id: MarketId): RegionId => catalog.markets[id].regionId;

type MapMarket = {
  id: MarketId;
  name: string;
  regionId: RegionId;
  status: MarketStatus;
  value: number;
  bin: MapBin;
  inScope: boolean;
};

type MapModel = {
  metric: Metric;
  snapshot: boolean;
  frame: FrameId;
  frameName: string;
  selected: MarketId | null;
  scopeName: string;
  markets: MapMarket[];
  list: MapMarket[];
};

const mapModel = (view: View): MapModel => {
  const frame = frameIdOf(view.place, regionOf);
  const markets = marketsOf(catalog).map(
    ({ id, name, regionId, status }): MapMarket => {
      const metrics = metricsOf({
        place: marketPlace(id),
        product: view.product,
        period: view.period,
      });
      const value = metrics[view.metric];
      return {
        id,
        name,
        regionId,
        status: marketStatusOf(view, status, metrics.attainment),
        value,
        bin: mapBin(value, view.metric),
        inScope: frame === "world" || frame === regionId,
      };
    },
  );
  return {
    metric: view.metric,
    snapshot: hasSnapshot(view),
    frame,
    frameName: frame === "world" ? "All regions" : catalog.regions[frame].name,
    selected: selectedMarket(view.place),
    scopeName: scopeNameOf(view, catalog),
    markets,
    list: markets.filter((m) => m.inScope).sort((a, b) => a.value - b.value),
  };
};

const RADAR_AXES = [
  "revenue",
  "growth",
  "attainment",
  "units",
  "portfolioShare",
] as const;
type RadarAxis = (typeof RADAR_AXES)[number];

type RadarScore = {
  value: number;
  rank: number;
  reach: number;
};
type RadarMarket = {
  id: MarketId;
  name: string;
  scores: Record<RadarAxis, RadarScore>;
};

type RadarModel = {
  period: Period;
  axes: RadarAxis[];
  markets: RadarMarket[];
  primary: RadarMarket;
  comparison: RadarMarket;
  third: RadarMarket | null;
};

const ranksOf = (values: readonly number[]): number[] => {
  const descending = [...values].sort((x, y) => y - x);
  return values.map((v) => descending.indexOf(v) + 1);
};

const reachOf = (rank: number, count: number): number =>
  0.25 + (0.75 * (count - rank)) / Math.max(1, count - 1);

const DEFAULT_PRIMARY: MarketId = "de";
const DEFAULT_COMPARISON: MarketId = "cn";

const radarPair = (
  place: Place,
  compare: MarketId | null,
): { primary: MarketId; comparison: MarketId } => {
  const [first, second] = place.type === "region" ? membersOf(place) : [];
  const primary = selectedMarket(place) ?? first ?? DEFAULT_PRIMARY;
  const comparison = [
    compare,
    second ?? DEFAULT_COMPARISON,
    ...MARKET_IDS,
  ].find((id) => id !== null && id !== primary);
  if (!comparison) throw new Error("Radar requires two distinct markets");
  return { primary, comparison };
};

const radarMarket = (
  markets: readonly RadarMarket[],
  id: MarketId,
): RadarMarket => {
  const market = markets.find((market) => market.id === id);
  if (!market) throw new Error(`Missing radar scores for ${id}`);
  return market;
};

const byAxis = <T>(valueOf: (axis: RadarAxis) => T): Record<RadarAxis, T> => ({
  revenue: valueOf("revenue"),
  growth: valueOf("growth"),
  attainment: valueOf("attainment"),
  units: valueOf("units"),
  portfolioShare: valueOf("portfolioShare"),
});

const radarModel = (view: View): RadarModel => {
  const portfolioRevenue = metricsOf({
    place: PORTFOLIO,
    product: view.product,
    period: view.period,
  }).actual;
  const measures = marketsOf(catalog).map(({ id, name }) => {
    const { actual, growth, attainment, units } = metricsOf({
      place: marketPlace(id),
      product: view.product,
      period: view.period,
    });
    const values: Record<RadarAxis, number> = {
      revenue: actual,
      growth,
      attainment,
      units,
      portfolioShare: (actual / portfolioRevenue) * 100,
    };
    return { id, name, values };
  });
  const ranks = byAxis((axis) => ranksOf(measures.map((m) => m.values[axis])));
  const markets = measures.map(({ id, name, values }, index): RadarMarket => {
    const scores = byAxis((axis) => {
      const rank = ranks[axis][index];
      if (rank === undefined) throw new Error(`Missing ${axis} rank for ${id}`);
      const reach = reachOf(rank, measures.length);
      return { value: values[axis], rank, reach };
    });
    return { id, name, scores };
  });
  const { primary, comparison } = radarPair(view.place, view.compare);
  const third = view.compare2;
  return {
    period: view.period,
    axes: [...RADAR_AXES],
    markets,
    primary: radarMarket(markets, primary),
    comparison: radarMarket(markets, comparison),
    third:
      third && third !== primary && third !== comparison
        ? radarMarket(markets, third)
        : null,
  };
};

type HeatCell = {
  period: Period;
  gap: number;
  step: HeatStep;
};
type HeatRow = { id: MarketId; name: string; cells: HeatCell[] };
type HeatGroup = { id: RegionId; name: string; rows: HeatRow[] };

type HeatmapModel = {
  periods: Period[];
  period: Period;
  selected: MarketId | null;
  placeName: string;
  groups: HeatGroup[];
};

const heatmapModel = (view: View): HeatmapModel => {
  const frame = frameIdOf(view.place, regionOf);
  const periods = windowPeriods(view);
  const rowOf = (id: MarketId, name: string): HeatRow => ({
    id,
    name,
    cells: periods.map((period) => {
      const gap =
        metricsOf({ place: marketPlace(id), product: view.product, period })
          .attainment - 100;
      return { period, gap, step: heatStep(gap) };
    }),
  });
  return {
    periods,
    period: view.period,
    selected: selectedMarket(view.place),
    placeName: scopeNameOf(view, catalog),
    groups: regionsOf(catalog)
      .filter(({ id }) => frame === "world" || frame === id)
      .map(({ id, name }) => ({
        id,
        name,
        rows: marketsOf(catalog)
          .filter((m) => m.regionId === id)
          .map((m) => rowOf(m.id, m.name)),
      })),
  };
};

type RecordModel = {
  scopeName: string;
  period: Period;
  actual: number;
  forecast: number;
  gap: number;
  priorYear: number;
  units: number;
  growth: number;
  attainment: number;
  status: Status | null;
  previous: { period: Period; change: number; changePct: number } | null;
  rows: number;
};

const changeSince = (
  actual: number,
  prior: number,
  period: Period,
): NonNullable<RecordModel["previous"]> => ({
  period,
  change: actual - prior,
  changePct: (actual / prior - 1) * 100,
});

const recordModel = (view: View): RecordModel => {
  const { actual, forecast, gap, priorYear, units, growth, attainment } =
    metricsOf(view);
  const before = previousPeriod(view.period);
  return {
    scopeName: scopeNameOf(view, catalog),
    period: view.period,
    actual,
    forecast,
    gap,
    priorYear,
    units,
    growth,
    attainment,
    status:
      view.place.type === "market" && hasSnapshot(view)
        ? catalog.markets[view.place.id].status
        : null,
    previous:
      before === null
        ? null
        : changeSince(
            actual,
            metricsOf({ ...view, period: before }).actual,
            before,
          ),
    rows:
      membersOf(view.place).length *
      (view.product ? 1 : productsOf(catalog).length),
  };
};

type BridgeStep = {
  id: ProductId;
  name: string;
  delta: number;
  from: number;
  to: number;
  left: number;
  width: number;
  connector: number;
};
type BridgeTotal = { period: Period; value: number; width: number };

type BridgeModel =
  | { type: "first"; period: Period }
  | {
      type: "bridge";
      scopeName: string;
      start: BridgeTotal;
      end: BridgeTotal;
      steps: BridgeStep[];
      floor: number;
      ceil: number;
      product: ProductId | null;
      caption: string;
    };

const MIN_STEP_WIDTH = 0.6;

const bridgeAxis = (
  values: readonly number[],
): { floor: number; ceil: number } => {
  const high = Math.max(...values);
  const unit = 10 ** Math.floor(Math.log10(high)) / 10;
  return {
    floor: Math.floor((Math.min(...values) * 0.82) / unit) * unit,
    ceil: high * 1.02,
  };
};

const bridgeModel = (view: View): BridgeModel => {
  const basket: Scope = {
    place: view.place,
    product: null,
    period: view.period,
  };
  const change = productChanges(basket);
  if (!change) return { type: "first", period: view.period };
  const start = metricsOf({ ...basket, period: change.previous }).actual;
  const end = metricsOf(basket).actual;
  const walked = change.rows.map((row, i) => {
    const from =
      start + change.rows.slice(0, i).reduce((sum, r) => sum + r.delta, 0);
    return {
      id: row.id,
      name: row.name,
      delta: row.delta,
      from,
      to: from + row.delta,
    };
  });
  const { floor, ceil } = bridgeAxis([
    start,
    end,
    ...walked.flatMap((s) => [s.from, s.to]),
  ]);
  const at = (n: number) => ((n - floor) / (ceil - floor)) * 100;
  const steps = walked.map((s): BridgeStep => ({
    ...s,
    left: at(Math.min(s.from, s.to)),
    width: Math.max(MIN_STEP_WIDTH, Math.abs(at(s.to) - at(s.from))),
    connector: at(s.to),
  }));
  return {
    type: "bridge",
    scopeName: scopeNameOf(basket, catalog),
    start: { period: change.previous, value: start, width: at(start) },
    end: { period: view.period, value: end, width: at(end) },
    steps,
    floor,
    ceil,
    product: view.product,
    caption: bridgeCaption(steps, floor),
  };
};

const bridgeCaption = (
  steps: readonly Pick<BridgeStep, "name" | "delta">[],
  floor: number,
): string => {
  const mover = steps.reduce<Pick<BridgeStep, "name" | "delta"> | null>(
    (most, s) =>
      most === null || Math.abs(s.delta) > Math.abs(most.delta) ? s : most,
    null,
  );
  const declined =
    steps.length > 0 && steps.every((s) => s.delta < 0)
      ? `All ${steps.length} products declined. `
      : "";
  const moved = mover ? `${mover.name} moved most. ` : "";
  return `${declined}${moved}Axis starts at ${dollars(floor)}.`;
};
