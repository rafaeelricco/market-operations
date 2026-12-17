/*
A comparison of two or three markets ranked against all markets on each measure.

The outer edge represents first place. Only the first selector changes the board's market.
Market share is a measure only in the latest all-product snapshot. Other views drop it and say so.
Selectors follow the latest URL choices while the plot and table wait for the server's scores.
The selectors and focus targets share the same markers over the server-rendered plot.
Each selector updates its own URL key. Changing the first market also preserves an implicit comparison.
The plot's arrow keys inspect values without changing the report.
*/

"use client"

export { RadarFrame }

import { ScrollArea } from "@ui/scroll-area"
import { useState, type KeyboardEvent, type ReactElement } from "react"
import { CENTER, RADIUS, pointAt, seriesOf, withBoard, type Series, type SeriesKey } from "@desk/radar/radar-layout"
import { Frame } from "@desk/frame"
import { useView } from "@desk/use-view"
import { DataTable, Radar as RadarIcon } from "@ui/icons"
import { IconSwap } from "@ui/icon-swap"
import { hasModifier } from "@ui/kbd"
import { NativeSelect, NativeSelectOption } from "@ui/native-select"
import { rovingIndex } from "@ui/toggle"
import type { RadarAxis, RadarBoard, RadarMarket, RadarModel } from "@server/analysis"
import { compact, count, formatPeriod, formatPeriodLong, percent } from "@domain/format"
import { LATEST_PERIOD, isMarketId, type MarketId } from "@domain/ids"
import { cn } from "@ui/utils"

const AXIS_LABEL: Record<RadarAxis, string> = {
  revenue: "Revenue",
  growth: "YoY",
  attainment: "Attainment",
  units: "Units",
  marketShare: "Market share",
}
const AXIS_VALUE: Record<RadarAxis, (n: number) => string> = {
  revenue: (n) => compact(n),
  growth: (n) => percent(n, true),
  attainment: (n) => percent(n),
  units: count,
  marketShare: (n) => percent(n),
}

const SERIES = {
  primary: { label: "First market", text: "fill-ink", marker: <circle r={3.5} strokeWidth={1.5} className="fill-lime stroke-ink" /> },
  comparison: { label: "Compare with", text: "fill-muted", marker: <rect x={-3} y={-3} width={6} height={6} strokeWidth={1.5} className="fill-surface stroke-muted" /> },
  third: { label: "Third market", text: "fill-graphite", marker: <path d="M0,-4.5 L4,3 L-4,3 Z" className="fill-graphite" /> },
}

const LABEL_GAP = 14

const anchorOf = (x: number): "start" | "end" | "middle" =>
  x > CENTER.x + 8 ? "start"
  : x < CENTER.x - 8 ? "end"
  : "middle"

function RadarFrame({ model, chart }: { model: RadarModel; chart: ReactElement | null }) {
  const { radar, update } = useView()
  const [showTable, setTable] = useState(false)
  const plot = showTable ? null : chart
  const table = plot === null
  const { primary, comparison, third } = radar
  const selections = seriesOf(radar)
  const next = model.choices.find(({ id }) => id !== primary && id !== comparison)

  const select: Record<SeriesKey, (id: MarketId) => void> = {
    primary: (id) =>
      update({
        place: { type: "market", id },
        evidence: false,
        compare: comparison,
      }),
    comparison: (id) => update({ compare: id }),
    third: (id) => update({ compare2: id }),
  }

  return (
    <Frame
      title="Market comparison"
      flush={table}
      tools={
        <>
          {next && (
            <button
              type="button"
              aria-expanded={third !== null}
              onClick={() => update({ compare2: third ? null : next.id })}
              className="h-8 rounded-control px-2 text-xs font-medium text-ink-2 hover:bg-hover hover:text-ink"
            >
              {third ? "Remove comparison" : "Add comparison"}
            </button>
          )}
          {chart && <IconSwap label="Show ranks as a table" returnLabel="Show radar chart" pressed={table} onPressedChange={setTable} off={<DataTable size={16} />} on={<RadarIcon size={16} />} />}
        </>
      }
    >
      <div className={cn("@container/choices", table && "mx-3 mt-3")}>
        <div
          className={cn(
            "grid grid-cols-1 gap-2",
            third ? "@min-[532px]/choices:grid-cols-3 pointer-coarse:@max-[620px]/choices:grid-cols-1" : "@min-[356px]/choices:grid-cols-2 pointer-coarse:@max-[412px]/choices:grid-cols-1"
          )}
        >
          {selections.map(({ key, market }) => (
            <MarketSelect
              key={key}
              seriesKey={key}
              value={market}
              choices={model.choices.filter((candidate) => selections.every((s) => s.key === key || s.market !== candidate.id))}
              onSelect={select[key]}
            />
          ))}
        </div>
      </div>
      {withBoard(model, (board) =>
        plot ? <RadarPlot board={board} chart={plot} /> : <RankTable board={board} caption={`Values and ranks among ${model.choices.length} markets, ${formatPeriod(model.period)}`} />
      )}
      <p className={cn("mt-2 text-xs text-muted peer-focus-within/radar:hidden", table && "px-3 last:pb-2")}>
        Rank among {model.choices.length} markets
        {!table && " · #1 at the edge"} · {formatPeriod(model.period)}
      </p>
      {!model.snapshot && <p className={cn("mt-1 text-xs text-muted", table && "px-3 pb-2")}>Market share is reported for {formatPeriodLong(LATEST_PERIOD)} across all products.</p>}
    </Frame>
  )
}

function MarketSelect({ seriesKey, value, choices, onSelect }: { seriesKey: SeriesKey; value: MarketId; choices: RadarModel["choices"]; onSelect: (id: MarketId) => void }) {
  return (
    <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 [&>div]:w-full">
      <svg aria-hidden="true" viewBox="-6 -6 12 12" className="size-3">
        {SERIES[seriesKey].marker}
      </svg>
      <NativeSelect
        aria-label={SERIES[seriesKey].label}
        size="sm"
        value={value}
        onChange={(event) => {
          if (isMarketId(event.target.value)) onSelect(event.target.value)
        }}
      >
        {choices.map((m) => (
          <NativeSelectOption key={m.id} value={m.id}>
            {m.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  )
}

function RadarPlot<Axis extends RadarAxis>({ board, chart }: { board: RadarBoard<Axis>; chart: ReactElement }) {
  const [cursor, setCursor] = useState({ row: 0, column: 0 })
  const { axes } = board
  const series = seriesOf(board)
  const rows = series.map(({ key, market }) => ({
    key,
    market,
    points: axes.map((axis, column) => {
      const { value, rank, reach } = market.scores[axis]
      const label = `${market.name}, ${AXIS_LABEL[axis]} ${AXIS_VALUE[axis](value)}, rank ${rank}`
      return { axis, label, ...pointAt(column, axes.length, reach * RADIUS) }
    }),
  }))
  const summary = series.map(({ market }) => `${market.name} ranks ${axes.map((axis) => `${AXIS_LABEL[axis]} ${market.scores[axis].rank}`).join(", ")}`).join(". ")
  const active = rows[cursor.row]?.points[cursor.column] ?? rows[0]?.points[0]

  function moveFocus(event: KeyboardEvent<SVGCircleElement>, row: number, column: number) {
    if (hasModifier(event)) return
    const vertical = event.key === "ArrowUp" || event.key === "ArrowDown"
    const next = vertical ? rovingIndex(event.key, row, rows.length) : rovingIndex(event.key, column, axes.length)
    if (next === null) return
    event.preventDefault()
    const index = vertical ? next * axes.length + column : row * axes.length + next
    event.currentTarget.ownerSVGElement?.querySelectorAll<SVGCircleElement>('[role="gridcell"]')[index]?.focus()
  }

  return (
    <>
      <svg
        viewBox={series.length === 3 ? "-28 0 356 268" : "0 0 300 268"}
        role="group"
        className="peer/radar mx-auto mt-2 block max-h-73 w-full overflow-visible @max-[300px]:-mx-2 @max-[300px]:w-[calc(100%+1rem)]"
      >
        <g role="img" aria-label={summary}>
          {chart}
          <RadarLabels axes={axes} series={series} />
          {rows.map(({ key, points }) =>
            points.map(({ axis, x, y }) => (
              <g key={`${key}-${axis}`} transform={`translate(${x} ${y})`}>
                {SERIES[key].marker}
              </g>
            ))
          )}
        </g>
        <g role="grid" aria-readonly="true" aria-label="Market rankings. Left and right change the measure. Up and down change the market.">
          {rows.map(({ key, market, points }, row) => (
            <g role="row" key={key} aria-label={market.name}>
              {points.map((point, column) => (
                <circle
                  key={point.axis}
                  role="gridcell"
                  tabIndex={active === point ? 0 : -1}
                  aria-label={point.label}
                  cx={point.x}
                  cy={point.y}
                  r={6}
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className="fill-transparent outline-none focus:stroke-ink forced-colors:focus:stroke-[CanvasText]"
                  onFocus={() => setCursor({ row, column })}
                  onKeyDown={(event) => moveFocus(event, row, column)}
                />
              ))}
            </g>
          ))}
        </g>
      </svg>
      <p aria-hidden="true" className="mt-2 hidden text-xs font-medium text-ink peer-focus-within/radar:block">
        {active?.label}
      </p>
    </>
  )
}

function RadarLabels<Axis extends RadarAxis>({ axes, series }: { axes: readonly Axis[]; series: Series<RadarMarket<Axis>>[] }) {
  return axes.map((axis, i) => {
    const { x: tx, y: ty } = pointAt(i, axes.length, RADIUS + LABEL_GAP)
    const lines = AXIS_LABEL[axis].split(" ")
    return (
      <g key={axis}>
        <text x={tx} y={ty - 6 - (lines.length - 1) * 12} textAnchor={anchorOf(tx)} className="fill-ink-2 text-[11.5px] font-medium @max-[300px]:text-[13px]">
          {lines.map((word, index) => (
            <tspan key={word} x={tx} dy={index === 0 ? 0 : 12}>
              {word}
            </tspan>
          ))}
        </text>
        <text x={tx} y={ty + 8} textAnchor={anchorOf(tx)} className="text-[11px] font-semibold @max-[300px]:text-[12.5px]">
          {series.map(({ key, market }, index) => (
            <tspan key={key} dx={index === 0 ? 0 : 4} className={SERIES[key].text}>
              #{market.scores[axis].rank}
            </tspan>
          ))}
        </text>
      </g>
    )
  })
}

function RankTable<Axis extends RadarAxis>({ board, caption }: { board: RadarBoard<Axis>; caption: string }) {
  const series = seriesOf(board)
  return (
    <ScrollArea orientation="horizontal" className="mt-2" viewportProps={{ "aria-label": "Comparison columns" }}>
      <table className="w-full border-separate border-spacing-0 text-right whitespace-nowrap @max-xs:[&_tr>:not(:first-child)]:pl-1.25 @max-xs:[&_tr>:not(:last-child)]:pr-1.25">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-xs text-muted">
            <th scope="col" className="sticky top-0 left-0 z-10 h-8 rounded-l-chip bg-surface-2 px-3 text-left font-medium">
              Measure
            </th>
            {series.map(({ market }) => (
              <th key={market.id} scope="col" className="sticky top-0 h-8 bg-surface-2 px-3 font-medium last:rounded-r-chip">
                {market.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {board.axes.map((axis) => (
            <tr key={axis} className="*:h-10 *:border-b *:px-3 last:*:border-transparent">
              <th scope="row" className="sticky left-0 bg-surface text-left font-normal">
                {AXIS_LABEL[axis]}
              </th>
              {series.map(({ market: m }) => (
                <td key={m.id}>
                  {AXIS_VALUE[axis](m.scores[axis].value)}
                  <span className="ml-1 text-xs text-muted">#{m.scores[axis].rank}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollArea>
  )
}
