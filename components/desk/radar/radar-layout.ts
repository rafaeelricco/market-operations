/*
The server plot and keyboard targets share one coordinate space and market order.
Pending selections use the same series order as committed scores.
*/

export { type Series, type SeriesKey, CENTER, RADIUS, pointAt, seriesOf }

import type { RadarSelection } from "@domain/view"
import type { RadarMarket } from "@server/analysis"

type SeriesKey = keyof RadarSelection
type Series<T = RadarMarket> = { key: SeriesKey; market: T }

const CENTER = { x: 150, y: 136 }
const RADIUS = 88

const hundredth = (n: number): number => Math.round(n * 100) / 100
const pointAt = (index: number, axes: number, r: number) => {
  const angle = (index * 2 * Math.PI) / axes
  return { x: hundredth(CENTER.x + Math.sin(angle) * r), y: hundredth(CENTER.y - Math.cos(angle) * r) }
}

const seriesOf = <T>({ primary, comparison, third }: RadarSelection<T>): Series<T>[] => {
  const series: Series<T>[] = [
    { key: "primary", market: primary },
    { key: "comparison", market: comparison },
  ]
  if (third !== null) series.push({ key: "third", market: third })
  return series
}
