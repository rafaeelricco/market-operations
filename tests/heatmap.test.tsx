// @vitest-environment jsdom
import { NuqsTestingAdapter } from "nuqs/adapters/testing"
import { renderToString } from "react-dom/server"
import { expect, test, vi } from "vitest"
import { renderPlot } from "@desk/echarts"
import { Heatmap } from "@desk/heatmap/heatmap-chart"
import { ViewProvider } from "@desk/use-view"
import { points } from "@domain/format"
import { heatmapModel } from "@server/analysis"
import { catalog } from "@server/catalog"
import { mayPortfolio } from "@/tests/views"

vi.mock("@desk/echarts", { spy: true })

const model = heatmapModel({ ...mayPortfolio, mode: "analyst", months: 24 })

function renderHeatmap() {
  const frame = document.createElement("div")
  frame.innerHTML = renderToString(
    <NuqsTestingAdapter searchParams="?mode=analyst&months=24">
      <ViewProvider markets={catalog.markets}>
        <Heatmap model={model} />
      </ViewProvider>
    </NuqsTestingAdapter>
  )
  return frame
}

test("each forecast gap shows its own month and matches the legend across market groups", () => {
  const frame = renderHeatmap()
  const legend = frame.querySelectorAll<HTMLElement>("i")
  const rows = frame.querySelectorAll("tr:has(td)")
  const markets = model.groups.flatMap((group) => group.rows)
  expect(rows).toHaveLength(markets.length)
  markets.forEach((market, i) => {
    const row = rows[i]
    const strip = frame.querySelector(`defs > g[id$="-${market.id}"]`)
    expect(row?.querySelector("th")?.textContent).toBe(market.name)
    const tiles = strip?.querySelectorAll("path")
    const cells = row?.querySelectorAll("td")
    expect(tiles).toHaveLength(24)
    market.cells.forEach(({ gap, step }, month) => {
      const cell = cells?.[month]
      expect(cell?.textContent).toBe(points(gap))
      expect(cell?.querySelector("use")?.getAttribute("href")).toBe(`#${strip?.id}`)
      expect(cell?.querySelector("svg")?.getAttribute("viewBox")).toBe(`${month * 10 + 1} 1 8 8`)
      expect(tiles?.[month]?.getAttribute("fill")).toBe(legend[step]?.style.backgroundColor)
    })
  })
})

test("one unavailable strip leaves readable controls and the next market still renders", () => {
  vi.mocked(renderPlot).mockReturnValueOnce(null)
  const rows = renderHeatmap().querySelectorAll("tr:has(td)")
  const buttons = rows[0]?.querySelectorAll("button")
  expect(buttons).toHaveLength(24)
  expect(rows[0]?.querySelector("use")).toBeNull()
  buttons?.forEach((button) => {
    expect(button).toHaveClass("text-ink")
    expect(button).toBeEnabled()
    expect(button).toHaveAccessibleName(/versus forecast/)
  })
  expect(rows[1]?.querySelectorAll("use")).toHaveLength(24)
})
