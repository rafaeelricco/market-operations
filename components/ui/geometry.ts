/*
Chart geometry for axis intervals and month labels.

The selected month keeps its label when space is tight.
*/

export { niceStep, tickIndices }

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

const tickIndices = (count: number, selected: number, width: number): ReadonlySet<number> => {
  const unit = width / Math.max(1, count - 1)
  const gap = Math.ceil(MIN_LABEL_GAP / Math.max(1, unit))
  const step = TICK_STEPS.find((n) => n >= gap) ?? gap
  const inner = Array.from({ length: Math.max(0, Math.ceil((count - 1 - step) / step)) }, (_, i) => (i + 1) * step)
  const candidates = [0, count - 1, ...inner]
  const kept = candidates.reduce<readonly number[]>((labels, index) => (labels.every((other) => Math.abs(index - other) >= gap) ? [...labels, index] : labels), [selected])
  return new Set(kept)
}
