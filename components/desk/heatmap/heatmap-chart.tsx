/*
ECharts renders each market's forecast gaps as a strip of ten-unit cells on the server.
Each table button shows the interior of its month, so column widths can follow the labels.
The same seven bins supply the legend. If a strip fails, its buttons still show the signed gaps.
*/

export { Heatmap }

import "server-only"
import { renderPlot } from "@desk/echarts"
import { HeatmapFrame } from "@desk/heatmap/heatmap-frame"
import { HEAT_STEPS, type HeatStep } from "@domain/scales"
import type { HeatmapModel, HeatRow } from "@server/analysis"

const colors: Record<HeatStep, string> = {
  0: "var(--color-negative)",
  1: "color-mix(in oklab, var(--color-negative) 55%, transparent)",
  2: "var(--color-negative-bg)",
  3: "var(--color-recessed)",
  4: "var(--color-positive-bg)",
  5: "color-mix(in oklab, var(--color-positive) 55%, transparent)",
  6: "var(--color-positive)",
}

function Heatmap({ model }: { model: HeatmapModel }) {
  const rows = model.groups.flatMap((group) => group.rows)
  const strips = Object.fromEntries(rows.map((row) => [row.id, renderStrip(row)] as const))
  return <HeatmapFrame model={model} strips={strips} colors={colors} />
}

function renderStrip({ cells }: HeatRow) {
  return renderPlot(
    {
      grid: { left: 0, right: 0, top: 0, bottom: 0 },
      xAxis: { type: "category", show: false, data: cells.map((_, i) => i) },
      yAxis: { type: "category", show: false, data: [0] },
      visualMap: { type: "piecewise", show: false, pieces: HEAT_STEPS.map((value) => ({ value, color: colors[value] })) },
      series: { type: "heatmap", silent: true, data: cells.map(({ step }, i) => [i, 0, step]) },
    },
    cells.length * 10,
    10
  )
}
