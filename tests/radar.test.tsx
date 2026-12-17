// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import * as echarts from "echarts/core"
import { NuqsTestingAdapter } from "nuqs/adapters/testing"
import { afterEach, expect, test, vi } from "vitest"
import { Radar } from "@desk/radar/radar-chart"
import { ViewProvider } from "@desk/use-view"
import { radarModel } from "@server/analysis"
import { catalog } from "@server/catalog"
import type { View } from "@domain/view"
import { mayPortfolio } from "@/tests/views"

vi.mock("echarts/core", { spy: true })

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const may: View = { ...mayPortfolio, mode: "analyst", compare2: "gb" }
const march: View = { ...may, period: "2026-03" }

const comparison = (view: View) => (
  <NuqsTestingAdapter searchParams="?mode=analyst&compare2=gb">
    <ViewProvider markets={catalog.markets}>
      <Radar model={radarModel(view)} />
    </ViewProvider>
  </NuqsTestingAdapter>
)

const renderComparison = (view: View = may) => render(comparison(view))

function expectAlignedVertices(measures: number) {
  const lines = screen.getByRole("img").querySelectorAll("polyline")
  const rows = screen.getAllByRole("row")
  expect(rows).toHaveLength(3)
  expect(Array.from(lines, (line) => line.getAttribute("stroke-dasharray"))).toEqual([null, "5,3", "1,3"])
  rows.forEach((row, i) => {
    const vertices = lines[i]?.getAttribute("points")?.split(" ").map(Number)
    const cells = row.querySelectorAll('[role="gridcell"]')
    expect(cells).toHaveLength(measures)
    cells.forEach((point, j) => {
      expect(vertices?.[2 * j]).toBeCloseTo(Number(point.getAttribute("cx")), 0)
      expect(vertices?.[2 * j + 1]).toBeCloseTo(Number(point.getAttribute("cy")), 0)
    })
  })
}

test("each plotted vertex lines up with its keyboard target in market and measure order", () => {
  renderComparison()
  expectAlignedVertices(5)
  expect(screen.getByRole("gridcell", { name: "Germany, Market share 8.9%, rank 12" })).toBeDefined()
  expect(screen.getByRole("gridcell", { name: "China, Market share 37.2%, rank 1" })).toBeDefined()
  expect(screen.queryByText(/Market share is reported/)).toBeNull()
})

test("an earlier month plots four measures and says where market share is reported", () => {
  renderComparison(march)
  expectAlignedVertices(4)
  expect(screen.queryByRole("gridcell", { name: /Market share/ })).toBeNull()
  expect(screen.getByRole("img").getAttribute("aria-label")).not.toMatch(/Market share/)
  expect(screen.getByText("Market share is reported for May 2026 across all products.")).toBeDefined()
  fireEvent.click(screen.getByRole("button", { name: "Show ranks as a table" }))
  const table = screen.getByRole("table", { name: /Values and ranks among 13 markets, Mar 2026/ })
  expect(
    within(table)
      .getAllByRole("rowheader")
      .map((header) => header.textContent)
  ).toEqual(["Revenue", "YoY", "Attainment", "Units"])
  expect(screen.getByText("Market share is reported for May 2026 across all products.")).toBeDefined()
})

test("the keyboard stop moves to a remaining measure when market share leaves the plot", () => {
  const { rerender } = renderComparison()
  fireEvent.focus(screen.getByRole("gridcell", { name: "China, Market share 37.2%, rank 1" }))
  expect(document.querySelectorAll('[role="gridcell"][tabindex="0"]')).toHaveLength(1)
  rerender(comparison(march))
  const stops = document.querySelectorAll('[role="gridcell"][tabindex="0"]')
  expect(stops).toHaveLength(1)
  expect(stops[0]?.getAttribute("aria-label")).toMatch(/^Germany, Revenue /)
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
