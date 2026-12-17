/*
Two aligned ECharts grids show actual revenue and the signed gap to forecast.
The browser scales fixed month bands to the plot width and keeps each bar centered inside its band.
*/

export { Revenue }

import "server-only"
import { renderPlot, type PlotOptions } from "@desk/echarts"
import { RevenueFrame } from "@desk/revenue/revenue-frame"
import { BAND, BAR_WIDTH, CHART_HEIGHT, revenueScale } from "@desk/revenue/revenue-layout"
import { toneOf } from "@domain/format"
import type { RevenueModel } from "@server/overview"

const gapColors = {
  positive: "var(--color-positive)",
  negative: "var(--color-negative)",
  neutral: "var(--color-line-strong)",
}

const revenueOptions = ({ points, selected }: RevenueModel): PlotOptions => {
  const { top, plotHeight, max, gapY, gapHeight } = revenueScale(points)
  const limit = Math.max(1, ...points.map((p) => Math.abs(p.gap)))
  const months = points.map((_, i) => i)
  return {
    grid: [
      { left: 0, right: 0, top, height: plotHeight },
      { left: 0, right: 0, top: gapY - gapHeight / 2, height: gapHeight },
    ],
    xAxis: [0, 1].map((gridIndex) => ({ type: "category", gridIndex, show: false, data: months })),
    yAxis: [
      { show: false, min: 0, max },
      { show: false, gridIndex: 1, min: -limit, max: limit },
    ],
    series: [
      {
        type: "bar",
        silent: true,
        barWidth: BAR_WIDTH,
        itemStyle: { borderRadius: [6, 6, 0, 0] },
        data: points.map(({ actual }, i) => ({
          value: actual,
          itemStyle: i === selected.index ? { color: "var(--color-action)" } : { color: `var(--bar-${i}, var(--color-bar))`, borderColor: "var(--color-muted)" },
        })),
      },
      {
        type: "bar",
        silent: true,
        xAxisIndex: 1,
        yAxisIndex: 1,
        barWidth: BAR_WIDTH / 2,
        barMinHeight: 1,
        itemStyle: { borderRadius: 1.5 },
        data: points.map(({ gap }) => ({ value: gap, itemStyle: { color: gapColors[toneOf(gap)] } })),
      },
    ],
  }
}

function Revenue({ model }: { model: RevenueModel }) {
  return <RevenueFrame model={model} bars={renderPlot(revenueOptions(model), BAND * model.points.length, CHART_HEIGHT)} />
}
