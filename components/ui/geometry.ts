/*
Chart geometry for sparklines, axis intervals and month labels.

The selected month keeps its label when space is tight.
*/

export { sparkPath, niceStep, tickIndices };

type Point = { x: number; y: number };

type SparkPath = {
  line: string;
  area: string;
  points: readonly Point[];
  baselineY: number | null;
};

const SPARK_PAD_X = 2;
const SPARK_PAD_Y = 3;

const fixed = (n: number): string => n.toFixed(1);

const sparkPath = (
  values: readonly number[],
  width: number,
  height: number,
  baseline?: number,
): SparkPath => {
  if (values.length === 0)
    return { line: "", area: "", points: [], baselineY: null };
  const all = baseline === undefined ? values : [...values, baseline];
  const low = Math.min(...all);
  const span = Math.max(...all) - low || 1;
  const xOf = (i: number) =>
    SPARK_PAD_X +
    (i * (width - 2 * SPARK_PAD_X)) / Math.max(1, values.length - 1);
  const yOf = (v: number) =>
    height - SPARK_PAD_Y - ((v - low) / span) * (height - 2 * SPARK_PAD_Y);
  const points = values.map((v, i) => ({ x: xOf(i), y: yOf(v) }));
  const line = points
    .map((p, i) => `${i ? "L" : "M"}${fixed(p.x)},${fixed(p.y)}`)
    .join("");
  return {
    line,
    area: `${line}L${fixed(xOf(values.length - 1))},${height}L${fixed(xOf(0))},${height}Z`,
    points,
    baselineY: baseline === undefined ? null : yOf(baseline),
  };
};

const NICE_MULTIPLES = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10] as const;

const niceStep = (range: number, target: number): number => {
  const raw = range / target;
  if (!(raw > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const multiple = NICE_MULTIPLES.find((m) => m * power >= raw) ?? 10;
  return multiple * power;
};

const MIN_LABEL_GAP = 52;
const TICK_STEPS = [1, 2, 3, 4, 6, 8, 12] as const;

const tickIndices = (
  count: number,
  selected: number,
  width: number,
): ReadonlySet<number> => {
  const unit = width / Math.max(1, count - 1);
  const gap = Math.ceil(MIN_LABEL_GAP / Math.max(1, unit));
  const step = TICK_STEPS.find((n) => n >= gap) ?? gap;
  const inner = Array.from(
    { length: Math.max(0, Math.ceil((count - 1 - step) / step)) },
    (_, i) => (i + 1) * step,
  );
  const candidates = [0, count - 1, ...inner];
  const kept = candidates.reduce<readonly number[]>(
    (labels, index) =>
      labels.every((other) => Math.abs(index - other) >= gap)
        ? [...labels, index]
        : labels,
    [selected],
  );
  return new Set(kept);
};
