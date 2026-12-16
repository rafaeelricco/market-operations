/*
Revenue chart layout and keyboard navigation.

The chip anchor follows the column exactly. The label adjusts for its rendered width in CSS. Navigation stops at the window edges.
*/

export {
  type RevenueLayout,
  roundedBar,
  revenueLayout,
  columnLabel,
  columnForKey,
};

import {
  formatPeriod,
  formatPeriodTick,
  toneOf,
  type Money,
  type Tone,
} from "@domain/format";
import { niceStep, tickIndices } from "@ui/geometry";
import type { Period } from "@domain/ids";
import type { RevenuePoint } from "@server/overview";

const AXIS = 56;
const TOP = 40;
const GAP_OFFSET = 18;
const GAP_HEIGHT = 44;
const LABEL_OFFSET = 20;
const BOTTOM = 8;
const CHART_CHROME = GAP_OFFSET + GAP_HEIGHT + LABEL_OFFSET + BOTTOM + TOP;
const MIN_PLOT_WIDTH = 200;
const STEPS = 4;
const HEADROOM = 1.06;

type RevenueColumn = {
  period: Period;
  x: number;
  cx: number;
  selected: boolean;
  bar: string;
  forecastY: number;
  priorY: number;
  gap: { y: number; height: number; tone: Tone };
  tick: string | null;
  tip: { x: number; y: number };
};

type RevenueLayout = {
  width: number;
  height: number;
  plotWidth: number;
  top: number;
  base: number;
  band: number;
  barWidth: number;
  priorRadius: number;
  grid: { value: number; y: number }[];
  gapTop: number;
  gapY: number;
  labelY: number;
  columns: RevenueColumn[];
  chip: { x: number; y: number } | null;
};

const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(high, value));

const roundedBar = (
  x: number,
  width: number,
  top: number,
  base: number,
): string => {
  const r = Math.min(6, width / 2, base - top);
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + width - r}Q${x + width},${top} ${x + width},${top + r}V${base}Z`;
};

const revenueLayout = (
  points: readonly RevenuePoint[],
  width: number,
  height: number,
  selectedIndex: number,
): RevenueLayout => {
  const plotWidth = Math.max(MIN_PLOT_WIDTH, width - AXIS);
  const plotHeight = Math.max(1, height - CHART_CHROME);
  const base = TOP + plotHeight;
  const gapTop = base + GAP_OFFSET;
  const gapY = gapTop + GAP_HEIGHT / 2;
  const labelY = gapTop + GAP_HEIGHT + LABEL_OFFSET;
  const band = plotWidth / Math.max(1, points.length);
  const barWidth = clamp(band * 0.56, 6, 30);
  const tallest = Math.max(
    0,
    ...points.flatMap((p) => [p.actual, p.forecast, p.priorYear]),
  );
  const step = niceStep(tallest * HEADROOM, STEPS);
  const yOf = (value: number) => base - (value / (step * STEPS)) * plotHeight;
  const widestGap = Math.max(0, ...points.map((p) => Math.abs(p.gap))) || 1;
  const gapOf = (gap: number) => (gap / widestGap) * (GAP_HEIGHT / 2 - 3);
  const ticks = tickIndices(points.length, selectedIndex, plotWidth);

  const columns = points.map((p, i): RevenueColumn => {
    const cx = i * band + band / 2;
    const h = gapOf(p.gap);
    return {
      period: p.period,
      x: i * band,
      cx,
      selected: i === selectedIndex,
      bar: roundedBar(cx - barWidth / 2, barWidth, yOf(p.actual), base),
      forecastY: yOf(p.forecast),
      priorY: yOf(p.priorYear),
      gap: {
        y: h > 0 ? gapY - h : gapY,
        height: Math.max(1, Math.abs(h)),
        tone: toneOf(p.gap),
      },
      tick: ticks.has(i)
        ? formatPeriodTick(p.period, i === 0 || i === selectedIndex)
        : null,
      tip: {
        x: clamp(cx, 96, plotWidth - 96),
        y: Math.max(0, yOf(Math.max(p.actual, p.forecast)) - 112),
      },
    };
  });

  const selected = points[selectedIndex];
  const column = columns[selectedIndex];
  const chip =
    selected && column
      ? {
          x: column.cx,
          y:
            yOf(
              Math.max(selected.actual, selected.forecast, selected.priorYear),
            ) - 38,
        }
      : null;

  return {
    width,
    height,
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
  };
};

const columnLabel = (point: RevenuePoint, money: Money): string =>
  `${formatPeriod(point.period)}, actual ${money(point.actual)}, forecast ${money(point.forecast)}, ` +
  `${money(point.gap, true)} versus forecast, prior year ${money(point.priorYear)}`;

const columnForKey = (
  key: string,
  index: number,
  count: number,
): number | null => {
  switch (key) {
    case "ArrowLeft":
      return Math.max(0, index - 1);
    case "ArrowRight":
      return Math.min(count - 1, index + 1);
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
};
