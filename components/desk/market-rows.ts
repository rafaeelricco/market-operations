/*
The market table filters and orders a copy of the supplied rows.
Resolve the visible columns and sort together. A hidden column falls back to the worst gap first.
*/

export { type MarketRow, type ChartRows, MARKET_LABELS, nextMarketSort, visibleRows }

import type { ReactElement } from "react"
import { isFlagged } from "@domain/market-status"
import { MARKET_KEYS, type MarketKey, type MarketShow, type MarketSort } from "@domain/view"
import type { MarketRows } from "@server/overview"

type ChartRows = MarketRows<{ trend: ReactElement | null; bar: ReactElement | null }>
type MarketRow = ChartRows["rows"][number]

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
} satisfies Record<MarketKey, string>

type Preferences = { dense: boolean; show: MarketShow; query: string; sort: MarketSort | null }
type MarketTable = { columns: MarketKey[]; sort: MarketSort; rows: MarketRow[] }

const DEFAULT_SORT = { key: "gap", direction: "ascending" } satisfies MarketSort

const marketColumns = (dense: boolean, snapshot: boolean): MarketKey[] => {
  if (!dense) return ["name", "actual", "gap", "growth", "attainment"]
  return MARKET_KEYS.filter((key) => snapshot || key !== "marketShare")
}

const nextMarketSort = (sort: MarketSort, key: MarketKey): MarketSort =>
  sort.key === key ?
    {
      key,
      direction: sort.direction === "ascending" ? "descending" : "ascending",
    }
  : { key, direction: key === "name" ? "ascending" : "descending" }

const matches = (row: MarketRow, query: string): boolean => query === "" || `${row.name} ${row.iso2}`.toLowerCase().includes(query)

const visibleRows = (model: ChartRows, { dense, show, query, sort }: Preferences): MarketTable => {
  const columns = marketColumns(dense, model.snapshot)
  const needle = query.trim().toLowerCase()
  const include = (row: MarketRow) => (show === "All" || isFlagged(row.status)) && matches(row, needle)
  const sorted = <Row extends MarketRow>(rows: readonly Row[], order: MarketSort, compare: (a: Row, b: Row) => number): MarketTable => {
    const sign = order.direction === "ascending" ? 1 : -1
    return { columns, sort: order, rows: rows.filter(include).sort((a, b) => compare(a, b) * sign) }
  }

  if (sort?.key === "marketShare") {
    if (dense && model.snapshot) return sorted(model.rows, sort, (a, b) => a.marketShare - b.marketShare)
  } else if (sort && columns.includes(sort.key)) {
    const key = sort.key
    return sorted<MarketRow>(model.rows, sort, (a, b) => (key === "name" ? a.name.localeCompare(b.name) : a[key] - b[key]))
  }
  return sorted<MarketRow>(model.rows, DEFAULT_SORT, (a, b) => a.gap - b.gap)
}
