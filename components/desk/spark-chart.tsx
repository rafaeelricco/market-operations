/*
ECharts draws trend lines and areas on the server. The selected month stays round at any card width.
The dated summary remains available if the chart cannot render.
*/

export { Spark }

import "server-only"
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

function trendSummary({ label, values, format, period, selected }: Trend) {
  const first = values[0]
  const last = values.at(-1)
  const current = values[selected]
  const start = PERIODS.indexOf(period) - selected
  const from = PERIODS[start]
  const to = PERIODS[start + values.length - 1]
  if (first === undefined || last === undefined || current === undefined || !from || !to) return null

  const direction =
    first === last ? "no net change"
    : last > first ? "up overall"
    : "down overall"
  const summary = [
    `${label}, ${values.length}-month trend, ${direction}.`,
    `${format(first)} in ${formatPeriodLong(from)} to ${format(last)} in ${formatPeriodLong(to)}.`,
    `Low ${format(Math.min(...values))}, high ${format(Math.max(...values))}.`,
    `Selected ${formatPeriodLong(period)}, ${format(current)}.`,
  ].join(" ")
  return { summary, current }
}

function Spark({ baseline, width, height = 32, area, ...trend }: Trend & { baseline?: number; width?: number; height?: number; area?: boolean }) {
  const description = trendSummary(trend)
  if (!description) return <span className="sr-only">{trend.label} trend unavailable.</span>
  const { summary, current } = description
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
  if (!chart) return <span className="sr-only">{summary}</span>
  return (
    <svg
      role="img"
      aria-label={summary}
      viewBox={`0 0 ${box} ${height}`}
      preserveAspectRatio="none"
      width={width}
      height={height}
      className={cn("block overflow-visible [&_path]:[vector-effect:non-scaling-stroke]", width === undefined && "w-full")}
    >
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
