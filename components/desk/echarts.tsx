/*
Render the dashboard's numeric series as SVG on the server.
The caller supplies fixed styles and renders labels in React. A failed render leaves the table available.
*/

export { renderPlot, type PlotOptions }

import "server-only"
import { init, use as register, type ComposeOption, type ECharts } from "echarts/core"
import {
  BarChart,
  CustomChart,
  HeatmapChart,
  LineChart,
  RadarChart,
  type BarSeriesOption,
  type CustomSeriesOption,
  type HeatmapSeriesOption,
  type LineSeriesOption,
  type RadarSeriesOption,
} from "echarts/charts"
import { GridComponent, VisualMapComponent, type VisualMapComponentOption, type GridComponentOption, type RadarComponentOption } from "echarts/components"
import { SVGRenderer } from "echarts/renderers"

register([BarChart, CustomChart, HeatmapChart, LineChart, GridComponent, VisualMapComponent, RadarChart, SVGRenderer])

type PlotOptions = ComposeOption<
  BarSeriesOption | CustomSeriesOption | HeatmapSeriesOption | LineSeriesOption | GridComponentOption | VisualMapComponentOption | RadarSeriesOption | RadarComponentOption
>

function renderPlot(options: PlotOptions, width: number, height: number) {
  let chart: ECharts | undefined
  try {
    chart = init(null, null, { renderer: "svg", ssr: true, width, height })
    chart.setOption({ ...options, animation: false })
    return <g aria-hidden="true" dangerouslySetInnerHTML={{ __html: chart.renderToSVGString() }} />
  } catch {
    return null
  } finally {
    chart?.dispose()
  }
}
