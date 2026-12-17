/*
ECharts shades in-scope countries in the original Natural Earth coordinate space.
The map and its keyboard targets share the same projection. A failed render leaves the ranked list available.
*/

export { Geography }

import "server-only"
import { renderPlot } from "@desk/echarts"
import { MapFrame } from "@desk/map/map-frame"
import { BIN_COLOR, world } from "@desk/map/world"
import type { MapModel } from "@server/analysis"

function Geography({ model, compact = false }: { model: MapModel; compact?: boolean }) {
  const chart = renderPlot(
    {
      series: {
        type: "custom",
        coordinateSystem: "none",
        silent: true,
        data: model.list.map((market) => market.value),
        renderItem: ({ dataIndex }) => {
          const market = model.list[dataIndex]
          if (!market) return null
          return { type: "path", shape: { pathData: world.markets[market.id].d }, style: { fill: BIN_COLOR[market.bin] } }
        },
      },
    },
    2000,
    920
  )
  return <MapFrame model={model} compact={compact} chart={chart} />
}
