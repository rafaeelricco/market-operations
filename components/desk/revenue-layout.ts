/*
Revenue chart layout and keyboard navigation.

The chip points to its column. The amount gutter leaves room for the label overhang and the axis text.
Navigation stops at the window edges.
*/

export { type RevenueLayout, BAND, BAR_WIDTH, CHART_HEIGHT, revenueScale, revenueLayout, columnLabel, columnForKey }

import { formatPeriod, formatPeriodTick, type Money } from "@domain/format"
import { niceStep, tickIndices } from "@ui/geometry"
import type { RevenuePoint } from "@server/overview"

const CHART_HEIGHT = 306
const BAND = 60
const BAR_WIDTH = 30
const AXIS = 72
const TOP = 40
const GAP_OFFSET = 18
const GAP_HEIGHT = 44
const LABEL_OFFSET = 20
const BOTTOM = 8
const CHART_CHROME = GAP_OFFSET + GAP_HEIGHT + LABEL_OFFSET + BOTTOM + TOP
const MIN_PLOT_WIDTH = 184
const STEPS = 4
const HEADROOM = 1.06

type RevenueLayout = ReturnType<typeof revenueLayout>

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value))

const revenueScale = (points: readonly RevenuePoint[]) => {
  const tallest = Math.max(0, ...points.flatMap((p) => [p.actual, p.forecast, p.priorYear]))
  const step = niceStep(tallest * HEADROOM, STEPS)
  const plotHeight = CHART_HEIGHT - CHART_CHROME
  const base = TOP + plotHeight
  const gapTop = base + GAP_OFFSET
  const gapY = gapTop + GAP_HEIGHT / 2
  return { step, max: step * STEPS, top: TOP, plotHeight, base, gapTop, gapY, gapHeight: GAP_HEIGHT - 6 }
}

const revenueLayout = (points: readonly RevenuePoint[], width: number, selectedIndex: number) => {
  const { step, max, plotHeight, base, gapTop, gapY } = revenueScale(points)
  const plotWidth = Math.max(MIN_PLOT_WIDTH, width - AXIS)
  const labelY = gapTop + GAP_HEIGHT + LABEL_OFFSET
  const band = plotWidth / Math.max(1, points.length)
  const barWidth = clamp(band * 0.56, 6, BAR_WIDTH)
  const yOf = (value: number) => base - (value / max) * plotHeight
  const ticks = tickIndices(points.length, selectedIndex, plotWidth)

  const columns = points.map((p, i) => {
    const cx = i * band + band / 2
    return {
      point: p,
      x: i * band,
      cx,
      selected: i === selectedIndex,
      forecastY: yOf(p.forecast),
      priorY: yOf(p.priorYear),
      tick: ticks.has(i) ? formatPeriodTick(p.period, i === 0 || i === selectedIndex) : null,
      tip: {
        x: clamp(cx, 96, plotWidth - 96),
        y: Math.max(0, yOf(Math.max(p.actual, p.forecast)) - 112),
      },
    }
  })

  const column = columns[selectedIndex]
  const chip =
    column ?
      {
        x: column.cx,
        y: yOf(Math.max(column.point.actual, column.point.forecast, column.point.priorYear)) - 38,
      }
    : null

  return {
    width,
    height: CHART_HEIGHT,
    plotWidth,
    top: TOP,
    base,
    band,
    barWidth,
    priorRadius: barWidth > 14 ? 3.5 : 2.5,
    grid: [1, 2, 3, 4].map((n) => ({ value: n * step, y: yOf(n * step) })),
    gapTop,
    gapY,
    labelY,
    columns,
    chip,
  }
}

const columnLabel = (point: RevenuePoint, money: Money): string =>
  `${formatPeriod(point.period)}, actual ${money(point.actual)}, forecast ${money(point.forecast)}, ` + `${money(point.gap, true)} versus forecast, prior year ${money(point.priorYear)}`

const columnForKey = (key: string, index: number, count: number): number | null => {
  switch (key) {
    case "ArrowLeft":
      return Math.max(0, index - 1)
    case "ArrowRight":
      return Math.min(count - 1, index + 1)
    case "Home":
      return 0
    case "End":
      return count - 1
    default:
      return null
  }
}
