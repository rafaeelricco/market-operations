/*
Reporting selections, market filters and month windows. Selecting a visible month keeps its window in place.
A drill and the return to its region keep all three compared markets, including an implicit peer.
*/

export {
  type Place,
  type Mode,
  type Metric,
  type AttentionFilter,
  type MarketShow,
  type MarketSort,
  type MarketKey,
  type Scope,
  type View,
  type RadarSelection,
  MONTHS,
  MODES,
  METRICS,
  ATTENTION_FILTERS,
  MARKET_KEYS,
  PORTFOLIO,
  placeOf,
  radarSelection,
  monthWindow,
  windowPeriods,
  changeView,
  samePlace,
  sameScope,
}

import { MARKET_IDS, PERIODS, type MarketId, type Period, type ProductId, type RegionId } from "@domain/ids"

type Place = { type: "portfolio" } | { type: "market"; id: MarketId } | { type: "region"; id: RegionId }

const MODES = ["executive", "analyst"] as const
const METRICS = ["attainment", "growth"] as const
const ATTENTION_FILTERS = ["all", "off_track", "at_risk"] as const
const MONTHS = [6, 12, 24] as const
type Mode = (typeof MODES)[number]
type Metric = (typeof METRICS)[number]
type AttentionFilter = (typeof ATTENTION_FILTERS)[number]
type Months = (typeof MONTHS)[number]

const MARKET_KEYS = ["name", "actual", "forecast", "gap", "priorYear", "growth", "attainment", "units", "marketShare"] as const
type MarketKey = (typeof MARKET_KEYS)[number]
type MarketSort = { key: MarketKey; direction: "ascending" | "descending" }
type MarketShow = "Watchlist" | "All"

type Scope = { place: Place; product: ProductId | null; period: Period }
type View = Scope & {
  months: Months
  from: Period | null
  mode: Mode
  metric: Metric
  compare: MarketId | null
  compare2: MarketId | null
  attention: AttentionFilter
  search: string
  show: MarketShow | null
  sort: MarketSort | null
  evidence: boolean
}

const PORTFOLIO: Place = { type: "portfolio" }

const placeOf = (market: MarketId | null, region: RegionId | null): Place =>
  market ? { type: "market", id: market }
  : region ? { type: "region", id: region }
  : PORTFOLIO

type MonthWindow = { start: number; from: Period | null }

const monthWindow = (period: Period, count: Months, from: Period | null): MonthWindow => {
  const selected = PERIODS.indexOf(period)
  const centered = Math.max(0, Math.min(selected - Math.floor(count / 2), PERIODS.length - count))
  const start = from ? PERIODS.indexOf(from) : -1
  const keeps = start >= 0 && start !== centered && start + count <= PERIODS.length && selected >= start && selected < start + count
  return keeps ? { start, from } : { start: centered, from: null }
}

const windowPeriods = (view: Pick<View, "period" | "months" | "from">): Period[] => {
  const { start } = monthWindow(view.period, view.months, view.from)
  return PERIODS.slice(start, start + view.months)
}

const DEFAULT_PRIMARY: MarketId = "de"
const DEFAULT_COMPARISON: MarketId = "cn"

type MarketRegions = Readonly<Record<MarketId, { readonly regionId: RegionId }>>
type RadarSelection<T = MarketId> = { primary: T; comparison: T; third: T | null }

const radarSelection = ({ place, compare, compare2 }: Pick<View, "place" | "compare" | "compare2">, markets: MarketRegions): RadarSelection => {
  const [first, second] = place.type === "region" ? MARKET_IDS.filter((id) => markets[id].regionId === place.id) : []
  const primary = place.type === "market" ? place.id : (first ?? DEFAULT_PRIMARY)
  const comparison = [compare, second ?? DEFAULT_COMPARISON, ...MARKET_IDS].find((id) => id !== null && id !== primary)
  if (!comparison) throw new Error("Radar requires two distinct markets")
  const third = compare2 === primary || compare2 === comparison ? null : compare2
  return { primary, comparison, third }
}

const drillPrimary = (from: Place, to: Place, markets: MarketRegions): MarketId | null => {
  if (to.type === "market") return to.id
  if (to.type !== "region" || from.type !== "market" || markets[from.id].regionId !== to.id) return null
  return radarSelection({ place: to, compare: null, compare2: null }, markets).primary
}

const comparisonsAfterDrill = (view: View, changes: Partial<View>, markets: MarketRegions): Pick<View, "compare" | "compare2"> | null => {
  if (view.evidence || changes.evidence || !changes.place) return null
  if (changes.compare !== undefined || changes.compare2 !== undefined || samePlace(view.place, changes.place)) return null
  const { primary, comparison, third } = radarSelection(view, markets)
  if (!third) return null
  const target = drillPrimary(view.place, changes.place, markets)
  if (target === comparison) return { compare: primary, compare2: third }
  if (target === third) return { compare: comparison, compare2: primary }
  return target ? { compare: comparison, compare2: third } : null
}

const changeView = (view: View, changes: Partial<View>, markets: MarketRegions): View => {
  const next = { ...view, ...changes }
  const current = monthWindow(view.period, view.months, view.from)
  const preferred =
    changes.from !== undefined ? changes.from
    : next.months === view.months ? (PERIODS[current.start] ?? null)
    : null
  return {
    ...next,
    ...comparisonsAfterDrill(view, changes, markets),
    from: monthWindow(next.period, next.months, preferred).from,
  }
}

const samePlace = (a: Place, b: Place): boolean => a.type === b.type && (a.type === "portfolio" || (b.type !== "portfolio" && a.id === b.id))

const sameScope = (a: Scope, b: Scope): boolean => samePlace(a.place, b.place) && a.product === b.product && a.period === b.period
