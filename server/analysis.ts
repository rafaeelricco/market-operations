/*
Server models for the map, market comparisons and the sales records behind a citation.

    View
        |-- map     --> ranked markets in the frame and background ids for the remaining outlines
        |-- radar   --> all choices and portfolio ranks for the compared markets, with ties sharing a rank
        |-- heatmap --> forecast gaps in percentage points for the same markets as the map
        +--> record --> figures for the exact scope

The bridge explains the change across all products in the selected place.
The first month has no previous record to compare or bridge from.
The radar ranks market share only in the latest all-product snapshot.
*/

export {
  type FrameId,
  type MapMarket,
  type MapModel,
  type RadarAxis,
  type RadarMarket,
  type RadarBoard,
  type RadarModel,
  type HeatRow,
  type HeatmapModel,
  type RecordModel,
  type BridgeStep,
  type BridgeTotal,
  type BridgeModel,
  frameIdOf,
  mapModel,
  rankOf,
  radarModel,
  heatmapModel,
  recordModel,
  bridgeModel,
}

import "server-only"
import { marketsOf, productsOf, regionsOf, scopeNameOf } from "@domain/catalog"
import { catalog, snapshotShare } from "@server/catalog"
import { dollars } from "@domain/format"
import { hasSnapshot, marketStatusOf, type MarketStatus } from "@domain/market-status"
import { heatStep, mapBin, type HeatStep, type MapBin } from "@domain/scales"
import { previousPeriod, type MarketId, type Period, type ProductId, type RegionId, type Status } from "@domain/ids"
import { membersOf, metricsOf, productChanges } from "@server/metrics"
import { radarSelection, windowPeriods, type Metric, type Place, type RadarSelection, type Scope, type View } from "@domain/view"

type FrameId = "world" | RegionId

const frameIdOf = (place: Place, regionOf: (id: MarketId) => RegionId): FrameId => {
  switch (place.type) {
    case "portfolio":
      return "world"
    case "region":
      return place.id
    case "market":
      return regionOf(place.id)
    default:
      return place satisfies never
  }
}

const marketPlace = (id: MarketId): Place => ({ type: "market", id })
const selectedMarket = (place: Place): MarketId | null => (place.type === "market" ? place.id : null)
const regionOf = (id: MarketId): RegionId => catalog.markets[id].regionId

type MapMarket = {
  id: MarketId
  name: string
  regionId: RegionId
  status: MarketStatus
  value: number
  bin: MapBin
}

type MapModel = {
  metric: Metric
  snapshot: boolean
  frame: FrameId
  frameName: string
  selected: MarketId | null
  scopeName: string
  backgroundIds: MarketId[]
  list: MapMarket[]
}

const mapModel = (view: View): MapModel => {
  const frame = frameIdOf(view.place, regionOf)
  const backgroundIds: MarketId[] = []
  const list: MapMarket[] = []
  for (const { id, name, regionId, status } of marketsOf(catalog)) {
    if (frame !== "world" && frame !== regionId) {
      backgroundIds.push(id)
      continue
    }
    const metrics = metricsOf({
      place: marketPlace(id),
      product: view.product,
      period: view.period,
    })
    const value = metrics[view.metric]
    list.push({
      id,
      name,
      regionId,
      status: marketStatusOf(view, status, metrics.attainment),
      value,
      bin: mapBin(value, view.metric),
    })
  }
  return {
    metric: view.metric,
    snapshot: hasSnapshot(view),
    frame,
    frameName: frame === "world" ? "All regions" : catalog.regions[frame].name,
    selected: selectedMarket(view.place),
    scopeName: scopeNameOf(view, catalog),
    backgroundIds,
    list: list.sort((a, b) => a.value - b.value),
  }
}

const SALES_AXES = ["revenue", "growth", "attainment", "units"] as const
const SNAPSHOT_AXES = [...SALES_AXES, "marketShare"] as const
type SalesAxis = (typeof SALES_AXES)[number]
type RadarAxis = (typeof SNAPSHOT_AXES)[number]

type RadarScore = {
  value: number
  rank: number
  reach: number
}
type RadarMarket<Axis extends RadarAxis = RadarAxis> = {
  id: MarketId
  name: string
  scores: Record<Axis, RadarScore>
}
type RadarBoard<Axis extends RadarAxis> = RadarSelection<RadarMarket<Axis>> & { axes: readonly Axis[] }

type RadarModel = {
  period: Period
  choices: readonly Pick<RadarMarket, "id" | "name">[]
} & (({ snapshot: true } & RadarBoard<RadarAxis>) | ({ snapshot: false } & RadarBoard<SalesAxis>))

type AxisRecord<Axis extends RadarAxis> = <T>(valueOf: (axis: Axis) => T) => Record<Axis, T>

const rankOf = (value: number, values: readonly number[]): number => 1 + values.filter((other) => other > value).length

const reachOf = (rank: number, count: number): number => 0.25 + (0.75 * (count - rank)) / Math.max(1, count - 1)

const bySalesAxis: AxisRecord<SalesAxis> = (valueOf) => ({
  revenue: valueOf("revenue"),
  growth: valueOf("growth"),
  attainment: valueOf("attainment"),
  units: valueOf("units"),
})

const bySnapshotAxis: AxisRecord<RadarAxis> = (valueOf) => ({ ...bySalesAxis(valueOf), marketShare: valueOf("marketShare") })

const salesValues = (scope: Scope): Record<SalesAxis, number> => {
  const { actual, growth, attainment, units } = metricsOf(scope)
  return { revenue: actual, growth, attainment, units }
}

const radarBoard = <Axis extends RadarAxis>(view: View, axes: readonly Axis[], byAxis: AxisRecord<Axis>, valuesOf: (id: MarketId) => Record<Axis, number>): RadarBoard<Axis> => {
  const measures = marketsOf(catalog).map(({ id, name }) => ({ id, name, values: valuesOf(id) }))
  const portfolioValues = byAxis((axis) => measures.map((m) => m.values[axis]))
  const scoredMarket = (id: MarketId): RadarMarket<Axis> => {
    const market = measures.find((market) => market.id === id)
    if (!market) throw new Error(`Missing radar measures for ${id}`)
    const scores = byAxis((axis) => {
      const value = market.values[axis]
      const rank = rankOf(value, portfolioValues[axis])
      const reach = reachOf(rank, measures.length)
      return { value, rank, reach }
    })
    return { id, name: market.name, scores }
  }
  const { primary, comparison, third } = radarSelection(view, catalog.markets)
  return {
    axes,
    primary: scoredMarket(primary),
    comparison: scoredMarket(comparison),
    third: third ? scoredMarket(third) : null,
  }
}

const radarModel = (view: View): RadarModel => {
  const period = view.period
  const choices = marketsOf(catalog).map(({ id, name }) => ({ id, name }))
  const sales = (id: MarketId) => salesValues({ place: marketPlace(id), product: view.product, period })
  if (!hasSnapshot(view)) return { period, choices, snapshot: false, ...radarBoard(view, SALES_AXES, bySalesAxis, sales) }
  const snapshot = (id: MarketId) => ({ ...sales(id), marketShare: snapshotShare(id) })
  return { period, choices, snapshot: true, ...radarBoard(view, SNAPSHOT_AXES, bySnapshotAxis, snapshot) }
}

type HeatCell = {
  period: Period
  gap: number
  step: HeatStep
}
type HeatRow = { id: MarketId; name: string; cells: HeatCell[] }
type HeatGroup = { id: RegionId; name: string; rows: HeatRow[] }

type HeatmapModel = {
  periods: Period[]
  period: Period
  selected: MarketId | null
  groups: HeatGroup[]
}

const heatmapModel = (view: View): HeatmapModel => {
  const frame = frameIdOf(view.place, regionOf)
  const periods = windowPeriods(view)
  const rowOf = (id: MarketId, name: string): HeatRow => ({
    id,
    name,
    cells: periods.map((period) => {
      const gap = metricsOf({ place: marketPlace(id), product: view.product, period }).attainment - 100
      return { period, gap, step: heatStep(gap) }
    }),
  })
  return {
    periods,
    period: view.period,
    selected: selectedMarket(view.place),
    groups: regionsOf(catalog)
      .filter(({ id }) => frame === "world" || frame === id)
      .map(({ id, name }) => ({
        id,
        name,
        rows: marketsOf(catalog)
          .filter((m) => m.regionId === id)
          .map((m) => rowOf(m.id, m.name)),
      })),
  }
}

type RecordModel = {
  scopeName: string
  period: Period
  actual: number
  forecast: number
  gap: number
  priorYear: number
  units: number
  growth: number
  attainment: number
  status: Status | null
  previous: { period: Period; change: number; changePct: number } | null
  rows: number
}

const changeSince = (actual: number, prior: number, period: Period): NonNullable<RecordModel["previous"]> => ({
  period,
  change: actual - prior,
  changePct: (actual / prior - 1) * 100,
})

const recordModel = (view: Scope): RecordModel => {
  const { actual, forecast, gap, priorYear, units, growth, attainment } = metricsOf(view)
  const before = previousPeriod(view.period)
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
    status: view.place.type === "market" && hasSnapshot(view) ? catalog.markets[view.place.id].status : null,
    previous: before === null ? null : changeSince(actual, metricsOf({ ...view, period: before }).actual, before),
    rows: membersOf(view.place).length * (view.product ? 1 : productsOf(catalog).length),
  }
}

type BridgeStep = {
  id: ProductId
  name: string
  delta: number
  from: number
  to: number
  left: number
  width: number
  connector: number
}
type BridgeTotal = { period: Period; value: number; width: number }

type BridgeModel =
  | { type: "first"; period: Period }
  | {
      type: "bridge"
      scopeName: string
      start: BridgeTotal
      end: BridgeTotal
      steps: BridgeStep[]
      floor: number
      ceil: number
      product: ProductId | null
      caption: string
    }

const MIN_STEP_WIDTH = 0.6

const bridgeAxis = (values: readonly number[]): { floor: number; ceil: number } => {
  const high = Math.max(...values)
  const unit = 10 ** Math.floor(Math.log10(high)) / 10
  return {
    floor: Math.floor((Math.min(...values) * 0.82) / unit) * unit,
    ceil: high * 1.02,
  }
}

const bridgeModel = (view: Scope): BridgeModel => {
  const basket: Scope = {
    place: view.place,
    product: null,
    period: view.period,
  }
  const change = productChanges(basket)
  if (!change) return { type: "first", period: view.period }
  const start = metricsOf({ ...basket, period: change.previous }).actual
  const end = metricsOf(basket).actual
  const walked = change.rows.map((row, i) => {
    const from = start + change.rows.slice(0, i).reduce((sum, r) => sum + r.delta, 0)
    return {
      id: row.id,
      name: row.name,
      delta: row.delta,
      from,
      to: from + row.delta,
    }
  })
  const { floor, ceil } = bridgeAxis([start, end, ...walked.flatMap((s) => [s.from, s.to])])
  const at = (n: number) => ((n - floor) / (ceil - floor)) * 100
  const steps = walked.map((s): BridgeStep => ({
    ...s,
    left: at(Math.min(s.from, s.to)),
    width: Math.max(MIN_STEP_WIDTH, Math.abs(at(s.to) - at(s.from))),
    connector: at(s.to),
  }))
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
  }
}

const bridgeCaption = (steps: readonly Pick<BridgeStep, "name" | "delta">[], floor: number): string => {
  const mover = steps.reduce<Pick<BridgeStep, "name" | "delta"> | null>((most, s) => (most === null || Math.abs(s.delta) > Math.abs(most.delta) ? s : most), null)
  const declined = steps.length > 0 && steps.every((s) => s.delta < 0) ? `All ${steps.length} products declined. ` : ""
  const moved = mover ? `${mover.name} moved most. ` : ""
  return `${declined}${moved}Axis starts at ${dollars(floor)}.`
}
