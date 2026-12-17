// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react"
import * as echarts from "echarts/core"
import { NuqsTestingAdapter } from "nuqs/adapters/testing"
import { afterEach, expect, test, vi } from "vitest"
import { Radar } from "@desk/radar/radar-chart"
import { ViewProvider } from "@desk/use-view"
import { radarModel } from "@server/analysis"
import { catalog } from "@server/catalog"
import { mayPortfolio } from "@/tests/views"

vi.mock("echarts/core", { spy: true })

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function renderComparison() {
  const model = radarModel({ ...mayPortfolio, mode: "analyst", compare2: "gb" })
  render(
    <NuqsTestingAdapter searchParams="?mode=analyst&compare2=gb">
      <ViewProvider markets={catalog.markets}>
        <Radar model={model} />
      </ViewProvider>
    </NuqsTestingAdapter>
  )
}

test("each plotted vertex lines up with its keyboard target in market and measure order", () => {
  renderComparison()
  const lines = screen.getByRole("img").querySelectorAll("polyline")
  const rows = screen.getAllByRole("row")
  expect(rows).toHaveLength(3)
  expect(Array.from(lines, (line) => line.getAttribute("stroke-dasharray"))).toEqual([null, "5,3", "1,3"])
  rows.forEach((row, i) => {
    const vertices = lines[i]?.getAttribute("points")?.split(" ").map(Number)
    const cells = row.querySelectorAll('[role="gridcell"]')
    expect(cells).toHaveLength(5)
    cells.forEach((point, j) => {
      expect(vertices?.[2 * j]).toBeCloseTo(Number(point.getAttribute("cx")), 0)
      expect(vertices?.[2 * j + 1]).toBeCloseTo(Number(point.getAttribute("cy")), 0)
    })
  })
})

test("a renderer failure releases the chart and leaves all three markets available in the table", () => {
  const chart = echarts.init(null, null, { renderer: "svg", ssr: true, width: 300, height: 268 })
  vi.spyOn(chart, "renderToSVGString").mockImplementation(() => {
    throw new Error("SVG unavailable")
  })
  vi.mocked(echarts.init).mockReturnValueOnce(chart)
  renderComparison()
  expect(chart.isDisposed()).toBe(true)
  expect(screen.getAllByRole("combobox")).toHaveLength(3)
  const first = within(screen.getByRole("combobox", { name: "First market" }))
  expect(first.getAllByRole("option")).toHaveLength(11)
  expect(first.queryByRole("option", { name: /China|United Kingdom/ })).toBeNull()
  const table = screen.getByRole("table", { name: /Values and ranks among 13 markets/ })
  expect(within(table).getAllByRole("cell")).toHaveLength(15)
  expect(screen.queryByRole("grid")).toBeNull()
})
