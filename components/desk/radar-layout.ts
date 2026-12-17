/*
The server plot and keyboard targets share one coordinate space and market order.
*/

export { type Series, type SeriesKey, CENTER, RADIUS, pointAt, seriesOf }

import type { RadarMarket, RadarModel } from "@server/analysis"

type SeriesKey = "primary" | "comparison" | "third"
type Series = { key: SeriesKey; market: RadarMarket }

const CENTER = { x: 150, y: 136 }
const RADIUS = 88

const hundredth = (n: number): number => Math.round(n * 100) / 100
const pointAt = (index: number, axes: number, r: number) => {
  const angle = (index * 2 * Math.PI) / axes
  return { x: hundredth(CENTER.x + Math.sin(angle) * r), y: hundredth(CENTER.y - Math.cos(angle) * r) }
}

const seriesOf = ({ primary, comparison, third }: RadarModel): Series[] => {
  const series: Series[] = [
    { key: "primary", market: primary },
    { key: "comparison", market: comparison },
  ]
  if (third) series.push({ key: "third", market: third })
  return series
}
