/*
The map and heatmap assign values to ordered color bins.
A boundary belongs to the lower bin. Attainment is measured against 100 percent and growth against zero.
*/

export {
  type MapBin,
  type HeatStep,
  MAP_BINS,
  MAP_KEY,
  mapBin,
  HEAT_STEPS,
  heatStep,
};

import type { Metric } from "@domain/view";

function binOf<T extends number>(
  value: number,
  boundaries: readonly (readonly [number, T])[],
  highest: T,
): T {
  for (const [upper, bin] of boundaries) {
    if (value <= upper) return bin;
  }
  return highest;
}

const MAP_BINS = [0, 1, 2, 3, 4] as const;
type MapBin = (typeof MAP_BINS)[number];

const GOAL: Record<Metric, number> = { attainment: 100, growth: 0 };
const MAP_STEPS = [
  [-5, 0],
  [-1, 1],
  [1, 2],
  [5, 3],
] as const;

const mapBin = (value: number, metric: Metric): MapBin =>
  binOf(value - GOAL[metric], MAP_STEPS, 4);

const MAP_KEY: Record<
  Metric,
  readonly [string, string, string, string, string]
> = {
  attainment: ["≤ 95", "95 – 99", "99 – 101", "101 – 105", "> 105%"],
  growth: ["≤ −5", "−5 – −1", "± 1", "1 – 5", "> 5%"],
};

const HEAT_STEPS = [0, 1, 2, 3, 4, 5, 6] as const;
type HeatStep = (typeof HEAT_STEPS)[number];
const HEAT_BOUNDS = [
  [-5, 0],
  [-2, 1],
  [-0.5, 2],
  [0.5, 3],
  [2, 4],
  [5, 5],
] as const;

const heatStep = (gap: number): HeatStep => binOf(gap, HEAT_BOUNDS, 6);
