/*
The market table filters and orders a copy of the supplied rows.
*/

export {
  type MarketSort,
  type MarketShow,
  DEFAULT_SORT,
  MARKET_LABELS,
  marketColumns,
  effectiveMarketSort,
  nextMarketSort,
  visibleRows,
};

import { isFlagged } from "@domain/market-status";
import type { MarketRow } from "@server/overview";

const MARKET_LABELS = {
  name: "Market",
  actual: "Revenue",
  forecast: "Forecast",
  gap: "Gap",
  priorYear: "Prior year",
  growth: "YoY",
  attainment: "Attainment",
  units: "Units",
  marketShare: "Mkt share",
} satisfies Partial<Record<keyof MarketRow, string>>;

type MarketKey = keyof typeof MARKET_LABELS;
type MarketSort = {
  key: MarketKey;
  direction: "ascending" | "descending";
};
type MarketShow = "Watchlist" | "All";

const DEFAULT_SORT: MarketSort = { key: "gap", direction: "ascending" };

const marketColumns = (dense: boolean, snapshot: boolean): MarketKey[] => {
  if (!dense) return ["name", "actual", "gap", "growth", "attainment"];
  const columns: MarketKey[] = [
    "name",
    "actual",
    "forecast",
    "gap",
    "priorYear",
    "growth",
    "attainment",
    "units",
  ];
  return snapshot ? [...columns, "marketShare"] : columns;
};

const effectiveMarketSort = (
  requested: MarketSort,
  columns: readonly MarketKey[],
): MarketSort => (columns.includes(requested.key) ? requested : DEFAULT_SORT);

const nextMarketSort = (sort: MarketSort, key: MarketKey): MarketSort =>
  sort.key === key
    ? {
        key,
        direction: sort.direction === "ascending" ? "descending" : "ascending",
      }
    : { key, direction: key === "name" ? "ascending" : "descending" };

const compareBy =
  (key: MarketKey) =>
  (a: MarketRow, b: MarketRow): number => {
    switch (key) {
      case "name":
        return a.name.localeCompare(b.name);
      case "marketShare":
        if (a.marketShare === null || b.marketShare === null)
          throw new Error("Market share sorting requires snapshot rows");
        return a.marketShare - b.marketShare;
      case "actual":
      case "forecast":
      case "gap":
      case "priorYear":
      case "growth":
      case "attainment":
      case "units":
        return a[key] - b[key];
      default:
        return key satisfies never;
    }
  };

const matches = (row: MarketRow, query: string): boolean =>
  query === "" || `${row.name} ${row.iso2}`.toLowerCase().includes(query);

const visibleRows = (
  rows: readonly MarketRow[],
  { show, query, sort }: { show: MarketShow; query: string; sort: MarketSort },
): MarketRow[] => {
  const needle = query.trim().toLowerCase();
  const sign = sort.direction === "ascending" ? 1 : -1;
  const compare = compareBy(sort.key);
  return rows
    .filter((row) => show === "All" || isFlagged(row.status))
    .filter((row) => matches(row, needle))
    .sort((a, b) => compare(a, b) * sign);
};
