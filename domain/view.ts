/*
Market selection and month windows. Selecting a visible month keeps its window in place.
*/

export {
  type Place,
  type Mode,
  type Metric,
  type Scope,
  type View,
  MONTHS,
  MODES,
  METRICS,
  PORTFOLIO,
  monthWindow,
  windowPeriods,
  changeView,
  samePlace,
  sameScope,
};

import {
  PERIODS,
  type MarketId,
  type Period,
  type ProductId,
  type RegionId,
} from "@domain/ids";

type Place =
  | { type: "portfolio" }
  | { type: "market"; id: MarketId }
  | { type: "region"; id: RegionId };

const MODES = ["executive", "analyst"] as const;
const METRICS = ["attainment", "growth"] as const;
const MONTHS = [6, 12, 24] as const;
type Mode = (typeof MODES)[number];
type Metric = (typeof METRICS)[number];
type Months = (typeof MONTHS)[number];

type Scope = { place: Place; product: ProductId | null; period: Period };
type View = Scope & {
  months: Months;
  from: Period | null;
  mode: Mode;
  metric: Metric;
  compare: MarketId | null;
  evidence: boolean;
};

const PORTFOLIO: Place = { type: "portfolio" };

type MonthWindow = { start: number; from: Period | null };

const monthWindow = (
  period: Period,
  count: Months,
  from: Period | null,
): MonthWindow => {
  const selected = PERIODS.indexOf(period);
  const centered = Math.max(
    0,
    Math.min(selected - Math.floor(count / 2), PERIODS.length - count),
  );
  const start = from ? PERIODS.indexOf(from) : -1;
  const keeps =
    start >= 0 &&
    start !== centered &&
    start + count <= PERIODS.length &&
    selected >= start &&
    selected < start + count;
  return keeps ? { start, from } : { start: centered, from: null };
};

const windowPeriods = (view: View): Period[] => {
  const { start } = monthWindow(view.period, view.months, view.from);
  return PERIODS.slice(start, start + view.months);
};

const changeView = (view: View, changes: Partial<View>): View => {
  const next = { ...view, ...changes };
  const current = monthWindow(view.period, view.months, view.from);
  const preferred =
    changes.from !== undefined
      ? changes.from
      : next.months === view.months
        ? (PERIODS[current.start] ?? null)
        : null;
  return {
    ...next,
    from: monthWindow(next.period, next.months, preferred).from,
  };
};

const samePlace = (a: Place, b: Place): boolean =>
  a.type === b.type &&
  (a.type === "portfolio" || (b.type !== "portfolio" && a.id === b.id));

const sameScope = (a: Scope, b: Scope): boolean =>
  samePlace(a.place, b.place) &&
  a.product === b.product &&
  a.period === b.period;
