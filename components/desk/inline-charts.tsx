/*
ECharts draws one horizontal bar chart per group. Each row displays a slice of that SVG.
Stable keys keep the slices paired with their controls when a table is sorted or filtered.
*/

export { attentionStrip, Markets, Products, ProductBridge }

import "server-only"
import type { ReactElement } from "react"
import { renderPlot } from "@desk/echarts"
import { Frame } from "@desk/frame"
import { MarketsFrame } from "@desk/markets"
import { Spark } from "@desk/spark-chart"
import { BridgeFrame } from "@desk/evidence"
import { ProductsFrame } from "@desk/products"
import { dollars, formatPeriod, toneOf } from "@domain/format"
import type { Status } from "@domain/ids"
import type { BridgeModel } from "@server/analysis"
import type { MarketsModel, ProductsModel } from "@server/overview"

type Bar = { id: string; width: number; color: string; left?: number }

function barRows(id: string, rows: Bar[], height: number, width = 100) {
  const plot = renderPlot(
    {
      grid: { top: 0, left: 0, right: 0, bottom: 0 },
      xAxis: { type: "value", min: 0, max: 100, show: false },
      yAxis: { type: "category", data: rows.map((_, i) => i), inverse: true, show: false },
      series: [
        { type: "bar", silent: true, stack: "row", barWidth: height, itemStyle: { color: "transparent" }, data: rows.map((row) => row.left ?? "-") },
        { type: "bar", silent: true, stack: "row", barWidth: height, itemStyle: { borderRadius: 2 }, data: rows.map((row) => ({ value: row.width, itemStyle: { color: row.color } })) },
      ],
    },
    width,
    height * rows.length
  )
  const bars: Record<string, ReactElement> = {}
  if (!plot) return { definitions: null, bars }
  const definitions = (
    <svg aria-hidden="true" className="absolute size-0">
      <defs>
        <g id={id}>{plot}</g>
      </defs>
    </svg>
  )
  for (const [index, row] of rows.entries()) {
    bars[row.id] = (
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" viewBox={`0 ${index * height} ${width} ${height}`} preserveAspectRatio="none">
        <use href={`#${id}`} />
      </svg>
    )
  }
  return { definitions, bars }
}

function Markets({ model, dense = false }: { model: MarketsModel; dense?: boolean }) {
  const { definitions, bars } = barRows(
    "market-attainment",
    model.rows.map((row) => ({
      id: row.id,
      width: row.fill * 100,
      color: row.attainment < 100 ? "var(--color-negative)" : "var(--color-ink-2)",
    })),
    4,
    36
  )
  const charts = model.rows.map((row) => {
    const trend = <Spark label={`${row.name} revenue`} values={row.spark} format={dollars} period={model.period} selected={model.sparkSelected} width={64} height={22} />
    return [row.id, { trend, bar: bars[row.id] }] as const
  })
  return (
    <>
      {definitions}
      <MarketsFrame model={model} dense={dense} charts={Object.fromEntries(charts)} />
    </>
  )
}

const statusColor = { off_track: "var(--color-negative)", at_risk: "var(--color-warning)", on_track: "var(--color-recessed)" }

function attentionStrip(cells: Status[]) {
  const { definitions, bars } = barRows(
    "attention-status",
    cells.map((status, i) => ({ id: String(i), width: 100, color: statusColor[status] })),
    24,
    10
  )
  if (!definitions) return null
  return (
    <span aria-hidden="true" className="mb-1 flex h-6 w-full gap-1">
      {definitions}
      {cells.map((status, i) => (
        <span key={i} className={status === "on_track" ? "relative min-w-0 flex-1 rounded-xs shadow-ring" : "relative min-w-0 flex-1"}>
          {bars[i]}
        </span>
      ))}
    </span>
  )
}

function Products({ model }: { model: ProductsModel }) {
  const { definitions, bars } = barRows(
    "product-share",
    model.rows.map(({ id, bar }) => ({ id, width: bar, color: "currentColor" })),
    8
  )
  return (
    <>
      {definitions}
      <ProductsFrame model={model} bars={bars} />
    </>
  )
}

const deltaColor = { positive: "var(--color-positive)", negative: "var(--color-negative)", neutral: "var(--color-line-strong)" }

function ProductBridge({ model }: { model: BridgeModel }) {
  if (model.type === "first") {
    return (
      <Frame title="Change by product">
        <p className="text-muted">No previous month to compare: the data starts in {formatPeriod(model.period)}. Pick a later month.</p>
      </Frame>
    )
  }
  const { definitions, bars } = barRows(
    "product-change",
    [
      { id: model.start.period, width: model.start.width, color: "var(--color-bar)" },
      ...model.steps.map(({ id, left, width, delta }) => ({ id, left, width, color: deltaColor[toneOf(delta)] })),
      { id: model.end.period, width: model.end.width, color: "var(--color-action)" },
    ],
    14,
    200
  )
  return (
    <>
      {definitions}
      <BridgeFrame model={model} bars={bars} />
    </>
  )
}
