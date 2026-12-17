/*
ECharts draws trend lines and areas on the server. The selected month stays round at any card width.
The dated summary and monthly values remain available if the chart cannot render.
*/

export { Spark }

import "server-only"
import { useId } from "react"
import { renderPlot } from "@desk/echarts"
import { formatPeriodLong } from "@domain/format"
import { PERIODS, type Period } from "@domain/ids"
import { cn } from "@ui/utils"

type Trend = {
  label: string
  values: readonly number[]
  format: (value: number) => string
  period: Period
  selected: number
}

function trendPoints({ values, format, period, selected }: Trend) {
  const start = PERIODS.indexOf(period) - selected
  const points = []
  for (const [index, value] of values.entries()) {
    const month = PERIODS[start + index]
    if (!month) return []
    points.push({ month: formatPeriodLong(month), value, formatted: format(value) })
  }
  return points
}

function trendSummary(trend: Trend) {
  const { label, values, format, selected } = trend
  const points = trendPoints(trend)
  const first = points[0]
  const last = points.at(-1)
  const current = points[selected]
  if (!first || !last || !current) return null

  const direction =
    first.value === last.value ? "no net change"
    : last.value > first.value ? "up overall"
    : "down overall"
  const summary = [
    `${label}, ${values.length}-month trend, ${direction}.`,
    `${first.formatted} in ${first.month} to ${last.formatted} in ${last.month}.`,
    `Low ${format(Math.min(...values))}, high ${format(Math.max(...values))}.`,
    `Selected ${current.month}, ${current.formatted}.`,
  ].join(" ")
  const monthlyValues = points.map(({ month, formatted }) => `${month}, ${formatted}.`).join(" ")
  return { summary, monthlyValues, current: current.value }
}

function Spark({ baseline, width, height = 32, area, ...trend }: Trend & { baseline?: number; width?: number; height?: number; area?: boolean }) {
  const descriptionId = useId()
  const description = trendSummary(trend)
  if (!description) return <span className="sr-only">{trend.label} trend unavailable.</span>
  const { summary, monthlyValues, current } = description
  const { values, selected } = trend

  const box = width ?? 100
  const all = baseline === undefined ? values : [...values, baseline]
  const min = Math.min(...all)
  const span = Math.max(...all) - min || 1
  const last = Math.max(1, values.length - 1)
  const y = (value: number) => height - 3 - ((value - min) / span) * (height - 6)
  const ink = "var(--color-ink)"
  const chart = renderPlot(
    {
      grid: { top: 3, bottom: 3, left: 2, right: 2 },
      xAxis: { type: "value", show: false, min: 0, max: last },
      yAxis: { type: "value", show: false, min, max: min + span },
      series: {
        type: "line",
        silent: true,
        showSymbol: false,
        clip: false,
        lineStyle: { color: ink, width: 1.5, cap: "round", join: "round" },
        ...(area && { areaStyle: { color: ink, opacity: 0.06, origin: min - (3 * span) / (height - 6) } }),
        data: values.map((v, i) => [i, v]),
      },
    },
    box,
    height
  )
  if (!chart) return <span className="sr-only">{`${summary} ${monthlyValues}`}</span>
  return (
    <svg
      role="img"
      aria-label={summary}
      aria-describedby={descriptionId}
      viewBox={`0 0 ${box} ${height}`}
      preserveAspectRatio="none"
      width={width}
      height={height}
      className={cn("block overflow-visible [&_path]:[vector-effect:non-scaling-stroke]", width === undefined && "w-full")}
    >
      <desc id={descriptionId}>{monthlyValues}</desc>
      {baseline !== undefined && <line x1={0} x2={box} y1={y(baseline)} y2={y(baseline)} strokeDasharray="2 2" vectorEffect="non-scaling-stroke" className="stroke-line-strong" />}
      {chart}
      <Dot x={2 + (selected * (box - 4)) / last} y={y(current)} />
    </svg>
  )
}

function Dot({ x, y }: { x: number; y: number }) {
  const d = `M${x},${y}h0`
  return (
    <>
      <path d={d} strokeWidth={8.5} strokeLinecap="round" className="stroke-ink" />
      <path d={d} strokeWidth={5.5} strokeLinecap="round" className="stroke-lime" />
    </>
  )
}
