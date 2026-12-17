/*
The geography frame shows attainment or growth on a choropleth or in a ranked market list.
Both views use the same in-scope markets, order and selection. Moving focus previews a value.
The other countries appear as background outlines without keyboard or pointer controls.
Activating a country selects it, or returns to its region if it is already selected.
*/

"use client"

export { MapFrame }

import { useId, useState, type KeyboardEvent, type MouseEvent, type ReactElement } from "react"
import { Frame, MarketStatusMark } from "@desk/frame"
import { mapTabStop } from "@desk/map/focus"
import { labelPosition, project } from "@desk/map/geometry"
import { useMapViewport } from "@desk/map/use-map-viewport"
import { BIN_COLOR, world } from "@desk/map/world"
import { useView } from "@desk/use-view"
import { Check, Globe, List, Map as MapIcon } from "@ui/icons"
import { glideRows } from "@ui/glide-list"
import { IconSwap } from "@ui/icon-swap"
import { hasModifier } from "@ui/kbd"
import { ScrollArea } from "@ui/scroll-area"
import { Toggle, rovingIndex } from "@ui/toggle"
import { MAP_BINS, MAP_KEY } from "@domain/scales"
import type { MapMarket, MapModel } from "@server/analysis"
import { mapPercent } from "@domain/format"
import type { MarketId } from "@domain/ids"
import { METRICS, type Metric } from "@domain/view"
import { cn } from "@ui/utils"

const METRIC_LABEL: Record<Metric, string> = {
  attainment: "Attainment",
  growth: "YoY growth",
}
const METRIC_TITLE: Record<Metric, string> = {
  attainment: "Forecast attainment",
  growth: "Year-over-year growth",
}
const LIST_TOGGLE = "Show markets as a list instead of a map"

const valueText = (m: MapMarket, metric: Metric): string => mapPercent(m.value, metric)

function MapFrame({ model, compact, chart }: { model: MapModel; compact: boolean; chart: ReactElement | null }) {
  const { view, update } = useView()
  const [showList, setList] = useState(false)
  const list = showList || !chart
  const metric = model.metric

  function select(m: MapMarket): void {
    update({
      place: m.id === model.selected ? { type: "region", id: m.regionId } : { type: "market", id: m.id },
      evidence: false,
    })
  }

  function showWorld(event: MouseEvent<HTMLButtonElement>): void {
    const frame = event.currentTarget.closest("section")
    if (event.detail === 0 && frame) {
      const target = list && chart && !view.evidence ? frame.querySelector<HTMLButtonElement>(`button[aria-label="${LIST_TOGGLE}"]`) : mapTabStop(frame)
      target?.focus()
    }
    update({ place: { type: "portfolio" }, evidence: false })
  }

  return (
    <Frame
      title="Geography"
      flush={list}
      className={cn(!list && "@min-[720px]/main:self-stretch @min-[720px]/main:[&>div]:flex @min-[720px]/main:[&>div]:flex-col")}
      tools={
        <>
          <Toggle label="Map measure" value={metric} values={METRICS} labelOf={(m) => METRIC_LABEL[m]} onChange={(m) => update({ metric: m })} />
          {chart && (
            <IconSwap
              label={LIST_TOGGLE}
              returnLabel="Show map"
              pressed={list}
              onPressedChange={setList}
              className="@max-[720px]/main:w-auto @max-[720px]/main:px-2 pointer-coarse:h-10 pointer-coarse:w-auto pointer-coarse:px-2"
              off={
                <>
                  <List size={16} />
                  <span className="ml-1 hidden text-xs @max-[720px]/main:inline pointer-coarse:inline">List</span>
                </>
              }
              on={
                <>
                  <MapIcon size={16} />
                  <span className="ml-1 hidden text-xs @max-[720px]/main:inline pointer-coarse:inline">Map</span>
                </>
              }
            />
          )}
        </>
      }
    >
      <span className="sr-only" role="status">
        {METRIC_TITLE[metric]} by market, {model.frameName}. Showing the {list ? "list" : "map"}.
      </span>
      <div className={cn("flex min-h-7 items-center justify-between gap-2 text-xs text-muted", list && "mx-3 mt-3 mb-2")}>
        <span className="font-medium text-ink-2">{model.frameName}</span>
        {model.frame !== "world" && (
          <button type="button" onClick={showWorld} className="inline-flex h-7 items-center gap-1 rounded-chip px-2 font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink">
            <Globe size={14} aria-hidden />
            Show world
          </button>
        )}
      </div>
      {list ?
        <MarketList model={model} onSelect={select} />
      : <Choropleth model={model} compact={compact} chart={chart} onSelect={select} />}
      {!list && <MapLegend metric={metric} />}
    </Frame>
  )
}

function MapLegend({ metric }: { metric: Metric }) {
  return (
    <ul aria-label={`${METRIC_TITLE[metric]} scale`} className="flex flex-wrap gap-x-2 gap-y-1 text-[11px]/4 text-muted">
      {MAP_BINS.map((bin) => (
        <li key={bin} className="inline-flex items-center gap-1 whitespace-nowrap">
          <i aria-hidden="true" className="size-2.5 rounded-xs forced-color-adjust-none" style={{ backgroundColor: BIN_COLOR[bin] }} />
          {MAP_KEY[metric][bin]}
        </li>
      ))}
    </ul>
  )
}

function MarketList({ model, onSelect }: { model: MapModel; onSelect: (m: MapMarket) => void }) {
  return (
    <ScrollArea orientation="both" className={cn(glideRows, "max-h-[65dvh] @min-[720px]/main:max-h-88")} viewportProps={{ "aria-label": "Geography table" }}>
      <table className="w-full border-separate border-spacing-0 text-right whitespace-nowrap @max-xs:[&_tr>:not(:first-child)]:pl-1.25 @max-xs:[&_tr>:not(:last-child)]:pr-1.25">
        <caption className="sr-only">
          {METRIC_TITLE[model.metric]} by market, {model.scopeName}
        </caption>
        <thead>
          <tr className="text-xs font-medium text-muted">
            <th scope="col" className="sticky top-0 left-0 z-30 h-8 rounded-l-chip bg-surface-2 px-3 text-left font-medium">
              Market
            </th>
            <th scope="col" className="sticky top-0 z-20 h-8 bg-surface-2 px-3 font-medium">
              {METRIC_LABEL[model.metric]}
            </th>
            <th scope="col" className="sticky top-0 z-20 h-8 rounded-r-chip bg-surface-2 px-3 text-left font-medium">
              {model.snapshot ? "Status" : "Plan"}
            </th>
          </tr>
        </thead>
        <tbody>
          {model.list.map((m) => {
            const current = m.id === model.selected
            return (
              <tr key={m.id} aria-current={current || undefined} className="*:h-10 *:px-3">
                <th scope="row" className="sticky left-0 z-10 bg-surface text-left font-medium">
                  <button
                    type="button"
                    data-geo-market={m.id}
                    aria-pressed={current}
                    onClick={() => onSelect(m)}
                    className="inline-flex h-10 w-full items-center gap-1 rounded-chip text-left hover:underline focus-visible:-outline-offset-1"
                  >
                    {m.name}
                    {current && <Check size={14} aria-hidden />}
                  </button>
                </th>
                <td>{valueText(m, model.metric)}</td>
                <td className="text-left">
                  <MarketStatusMark status={m.status} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </ScrollArea>
  )
}

function rangeText({ list, metric }: MapModel): string {
  const low = list[0]
  const high = list.at(-1)
  if (!low || !high) return ""
  return `${list.length} markets, from ${valueText(low, metric)} in ${low.name} to ${valueText(high, metric)} in ${high.name}.`
}

function Choropleth({ model, compact, chart, onSelect }: { model: MapModel; compact: boolean; chart: ReactElement; onSelect: (m: MapMarket) => void }) {
  const description = useId()
  const [hover, setHover] = useState<MarketId | null>(null)
  const [focus, setFocus] = useState<MarketId | null>(null)
  const { observePlot, width, height, projection } = useMapViewport(model.frame, compact)
  const { list, selected, metric } = model
  const focused = list.find((market) => market.id === focus)
  const stop = focused?.id ?? selected ?? list[0]?.id
  const labelled = list.find((market) => market.id === hover) ?? focused ?? list.find((market) => market.id === selected)
  const transform = `translate(${projection.dx} ${projection.dy}) scale(${projection.scale})`

  function move(event: KeyboardEvent<SVGPathElement>, market: MapMarket, index: number): void {
    if (hasModifier(event)) return
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      if (!event.repeat) onSelect(market)
      return
    }
    const next = rovingIndex(event.key, index, list.length)
    if (next === null) return
    event.preventDefault()
    event.currentTarget.ownerSVGElement?.querySelectorAll<SVGPathElement>('[role="button"]')[next]?.focus({ preventScroll: true })
  }

  return (
    <div
      ref={observePlot}
      className={cn(
        "relative mt-1 mb-3 max-h-73 w-full @min-[720px]/main:aspect-auto @min-[720px]/main:max-h-none @min-[720px]/main:min-h-30 @min-[720px]/main:flex-1",
        compact ? "aspect-[1.7]" : "aspect-[2.05]"
      )}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="absolute inset-0 h-full w-full overflow-hidden forced-color-adjust-none"
        role="group"
        aria-label={`${METRIC_TITLE[metric]} map, ${model.frameName}`}
        aria-describedby={description}
      >
        <desc id={description}>
          {rangeText(model)} Use the arrow keys to browse by value, Home and End to reach the extremes, and Enter or Space to select a market. Select it again to return to its region.
        </desc>
        <g transform={transform} fillRule="evenodd" strokeLinejoin="round">
          <g aria-hidden="true" className="pointer-events-none fill-land stroke-surface forced-colors:fill-[Canvas] forced-colors:stroke-[GrayText]" strokeWidth={0.5}>
            <path d={world.land} vectorEffect="non-scaling-stroke" />
            {model.backgroundIds.map((id) => (
              <path key={id} d={world.markets[id].d} vectorEffect="non-scaling-stroke" />
            ))}
          </g>
          <g data-geo-fills="" className="pointer-events-none">
            {chart}
          </g>
          {list.map((market, index) => (
            <path
              key={market.id}
              d={world.markets[market.id].d}
              data-geo-market={market.id}
              role="button"
              tabIndex={market.id === stop ? 0 : -1}
              aria-pressed={market.id === selected}
              aria-label={`${market.name}, ${valueText(market, metric)} ${METRIC_TITLE[metric].toLowerCase()}`}
              vectorEffect="non-scaling-stroke"
              strokeWidth={0.5}
              className="cursor-pointer fill-transparent stroke-surface hover:stroke-ink hover:stroke-[1.5] focus-visible:outline-none forced-colors:stroke-[CanvasText]"
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setHover(market.id)
              }}
              onPointerLeave={() => setHover(null)}
              onFocus={(event) => {
                if (!event.currentTarget.matches(":focus-visible")) return
                setHover(null)
                setFocus(market.id)
              }}
              onBlur={() => setFocus(null)}
              onKeyDown={(event) => move(event, market, index)}
              onClick={() => onSelect(market)}
            />
          ))}
          <MapOutlines selected={selected} focused={focused?.id ?? null} />
        </g>
      </svg>
      {labelled && <MapLabel market={labelled} metric={metric} picked={labelled.id === selected} position={labelPosition(project(projection, world.markets[labelled.id].anchor), width, height)} />}
    </div>
  )
}

function MapOutlines({ selected, focused }: { selected: MarketId | null; focused: MarketId | null }) {
  return (
    <g aria-hidden="true" className="pointer-events-none fill-none stroke-ink forced-colors:stroke-[CanvasText]">
      {selected && (
        <>
          <path d={world.markets[selected].d} vectorEffect="non-scaling-stroke" strokeWidth={4} />
          <path d={world.markets[selected].d} vectorEffect="non-scaling-stroke" strokeWidth={2} className="stroke-lime forced-colors:stroke-[Highlight]" />
        </>
      )}
      {focused && <path d={world.markets[focused].d} vectorEffect="non-scaling-stroke" strokeWidth={2} strokeDasharray={focused === selected ? "4 3" : undefined} />}
    </g>
  )
}

function MapLabel({ market, metric, picked, position }: { market: MapMarket; metric: Metric; picked: boolean; position: { left: number; top: number } }) {
  return (
    <span
      aria-hidden="true"
      style={{
        top: `clamp(0px, ${position.top}%, 100% - 1.5rem)`,
        translate: `clamp(0px, ${position.left}cqw - 50%, 100cqw - 100%)`,
      }}
      className={cn(
        "pointer-events-none absolute left-0 z-10 inline-flex h-6 max-w-full items-center gap-2 rounded-control px-2 text-xs font-medium whitespace-nowrap shadow-floating forced-colors:border",
        picked ? "bg-action text-surface" : "bg-surface text-ink"
      )}
    >
      {market.name}
      <b className={cn("font-semibold", picked && "text-lime")}>{valueText(market, metric)}</b>
    </span>
  )
}
