/*
Revenue chart layout and keyboard navigation.

The selected month keeps its label when space is tight. The focus outline ends above the labels.
The amount gutter leaves room for the label overhang and the axis text.
Navigation stops at the window edges.
*/

export { type RevenueLayout, BAND, BAR_WIDTH, CHART_HEIGHT, revenueScale, revenueLayout, columnLabel, columnForKey }

import { formatPeriod, formatPeriodTick, type Money } from "@domain/format"
import type { RevenueModel, RevenuePoint } from "@server/overview"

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

const NICE_MULTIPLES = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10] as const

const niceStep = (range: number, target: number): number => {
  const raw = range / target
  if (!(raw > 0)) return 1
  const power = 10 ** Math.floor(Math.log10(raw))
  const multiple = NICE_MULTIPLES.find((m) => m * power >= raw) ?? 10
  return multiple * power
}

const MIN_LABEL_GAP = 52
const TICK_STEPS = [1, 2, 3, 4, 6, 8, 12] as const

const tickIndices = (count: number, selected: number, band: number): ReadonlySet<number> => {
  const gap = Math.ceil(MIN_LABEL_GAP / band)
  const step = TICK_STEPS.find((n) => n >= gap) ?? gap
  const inner = Array.from({ length: Math.max(0, Math.ceil((count - 1 - step) / step)) }, (_, i) => (i + 1) * step)
  const candidates = [0, count - 1, ...inner]
  const kept = candidates.reduce<readonly number[]>((labels, index) => (labels.every((other) => Math.abs(index - other) >= gap) ? [...labels, index] : labels), [selected])
  return new Set(kept)
}

const revenueScale = (points: readonly RevenuePoint[]) => {
  const tallest = Math.max(0, ...points.flatMap((p) => [p.actual, p.forecast, p.priorYear]))
  const step = niceStep(tallest * HEADROOM, STEPS)
  const plotHeight = CHART_HEIGHT - CHART_CHROME
  const base = TOP + plotHeight
  const gapTop = base + GAP_OFFSET
  const gapY = gapTop + GAP_HEIGHT / 2
  return { step, max: step * STEPS, top: TOP, plotHeight, base, gapTop, gapY, gapHeight: GAP_HEIGHT - 6 }
}

const revenueLayout = ({ points, selected }: Pick<RevenueModel, "points" | "selected">, width: number) => {
  const { step, max, plotHeight, base, gapTop, gapY } = revenueScale(points)
  const plotWidth = Math.max(MIN_PLOT_WIDTH, width - AXIS)
  const gapBottom = gapTop + GAP_HEIGHT
  const labelY = gapBottom + LABEL_OFFSET
  const focusTop = TOP - 11
  const band = plotWidth / points.length
  const barWidth = clamp(band * 0.56, 6, BAR_WIDTH)
  const yOf = (value: number) => base - (value / max) * plotHeight
  const center = (index: number) => index * band + band / 2
  const ticks = tickIndices(points.length, selected.index, band)

  const columns = points.map((p, i) => {
    const cx = center(i)
    return {
      point: p,
      x: i * band,
      cx,
      selected: i === selected.index,
      forecastY: yOf(p.forecast),
      priorY: yOf(p.priorYear),
      tick: ticks.has(i) ? formatPeriodTick(p.period, i === 0 || i === selected.index) : null,
      tip: {
        x: clamp(cx, 96, plotWidth - 96),
        y: Math.max(0, yOf(Math.max(p.actual, p.forecast)) - 112),
      },
    }
  })

  const { actual, forecast, priorYear } = selected.point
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
    focus: { y: focusTop, height: gapBottom - focusTop },
    columns,
    chip: { x: center(selected.index), y: yOf(Math.max(actual, forecast, priorYear)) - 38 },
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
