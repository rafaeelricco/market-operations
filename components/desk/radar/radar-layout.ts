/*
The server plot and keyboard targets share one coordinate space and market order.
Pending selections use the same series order as committed scores.
`withBoard` hands a reader the markets together with exactly the axes they were scored on.
*/

export { type Series, type SeriesKey, CENTER, RADIUS, pointAt, seriesOf, withBoard }

import type { RadarSelection } from "@domain/view"
import type { RadarAxis, RadarBoard, RadarMarket, RadarModel } from "@server/analysis"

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

const withBoard = <Result>(model: RadarModel, read: <Axis extends RadarAxis>(board: RadarBoard<Axis>) => Result): Result => (model.snapshot ? read(model) : read(model))
