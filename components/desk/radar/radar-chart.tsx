/*
Apache ECharts draws the comparison on the server in the keyboard grid's coordinate space.
Only numeric scores and fixed styles enter the SVG. React owns all text and interaction.
If drawing fails, the selectors and rank table remain available.
*/

export { Radar }

import "server-only"
import { renderPlot, type PlotOptions } from "@desk/echarts"
import { RadarFrame } from "@desk/radar/radar-frame"
import { CENTER, RADIUS, seriesOf } from "@desk/radar/radar-layout"
import type { RadarModel } from "@server/analysis"

const line = "var(--color-line)"
const ink = "var(--color-ink)"

const styles = {
  primary: { lineStyle: { color: ink, width: 1.75 }, areaStyle: { color: ink, opacity: 0.07 } },
  comparison: { lineStyle: { color: "var(--color-muted)", type: [5, 3] } },
  third: { lineStyle: { color: "var(--color-graphite)", type: [1, 3] } },
}

const radarOptions = (model: RadarModel): PlotOptions => ({
  radar: {
    center: [CENTER.x, CENTER.y],
    radius: RADIUS,
    clockwise: true,
    indicator: model.axes.map(() => ({ min: 0, max: 1 })),
    axisName: { show: false },
    axisLine: { lineStyle: { color: line } },
    splitArea: { show: false },
    splitNumber: 4,
    splitLine: { lineStyle: { color: ["var(--color-line-strong)", line, line, line] } },
  },
  series: {
    type: "radar",
    silent: true,
    symbol: "none",
    lineStyle: { width: 1.5, cap: "round" },
    data: seriesOf(model).map(({ key, market }) => ({
      ...styles[key],
      value: model.axes.map((axis) => market.scores[axis].reach),
    })),
  },
})

function Radar({ model }: { model: RadarModel }) {
  return <RadarFrame model={model} chart={renderPlot(radarOptions(model), 300, 268)} />
}
