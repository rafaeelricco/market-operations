// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NuqsTestingAdapter } from "nuqs/adapters/testing"
import { createLoader } from "nuqs/server"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { mapHeight } from "@desk/map/geometry"
import { MapFrame } from "@desk/map/map"
import { world } from "@desk/map/world"
import { viewOf, viewParsers } from "@desk/query"
import { ViewProvider } from "@desk/use-view"
import { catalog } from "@server/catalog"
import { mapModel } from "@server/analysis"

const load = createLoader(viewParsers)
const map = (query = "", compact = false) => (
  <NuqsTestingAdapter searchParams={query}>
    <ViewProvider markets={catalog.markets}>
      <MapFrame model={mapModel(viewOf(load(query)))} compact={compact} />
    </ViewProvider>
  </NuqsTestingAdapter>
)

type Resize = (entries: { contentRect: { width: number; height: number } }[]) => void

let observer: {
  resize(width: number, height?: number): void
  disconnect(): void
}
class MapObserver {
  readonly disconnect = vi.fn()
  readonly observe = vi.fn()

  constructor(report: Resize) {
    observer = {
      disconnect: this.disconnect,
      resize: (width, height = mapHeight(width, false)) => act(() => report([{ contentRect: { width, height } }])),
    }
  }
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", MapObserver)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const plot = () => screen.getByRole("group", { name: / map,/ })
const markets = () => within(plot()).getAllByRole("button")
const tabStops = () => plot().querySelectorAll('[tabindex="0"]')

test("all thirteen markets have named country shapes before the first measurement", () => {
  const markup = renderToString(map())
  expect(markup).toContain(world.markets.de.d)
  expect(markup).toContain("Germany, 92.2% forecast attainment")
  render(map())
  expect(markets()).toHaveLength(13)
  expect(plot()).toHaveAccessibleDescription(/13 markets, from 92.2% in Germany to 106.6% in China.*arrow keys/)
  expect(tabStops()).toHaveLength(1)
  expect(tabStops()[0]).toHaveAttribute("d", world.markets.de.d)
  observer.resize(0)
  observer.resize(1)
  expect(markets()).toHaveLength(13)
  expect(plot()).toHaveAttribute("viewBox", "0 0 520 254")
})

test("the last measurable size survives collapse until width or height changes", () => {
  render(map())
  observer.resize(410, 148)
  expect(plot()).toHaveAttribute("viewBox", "0 0 410 148")
  observer.resize(0, 148)
  observer.resize(410, 0)
  expect(plot()).toHaveAttribute("viewBox", "0 0 410 148")
  observer.resize(410.2, 212.1)
  expect(plot()).toHaveAttribute("viewBox", "0 0 410 212")
  observer.resize(256, 125)
  expect(plot()).toHaveAttribute("viewBox", "0 0 256 125")
})

test("regional and compact changes preserve the focused country and its measured projection", async () => {
  const user = userEvent.setup()
  const { rerender, unmount } = render(map())
  observer.resize(410, 212)
  const germany = screen.getByRole("button", { name: /^Germany,/ })
  const projection = germany.parentElement?.getAttribute("transform")
  act(() => germany.focus())
  await user.keyboard("{ArrowDown}")
  const italy = screen.getByRole("button", { name: /^Italy,/ })
  expect(italy).toHaveFocus()
  rerender(map("?market=it", true))
  expect(italy).toHaveFocus()
  expect(italy).toHaveAttribute("aria-pressed", "true")
  expect(tabStops()).toHaveLength(1)
  expect(tabStops()[0]).toBe(italy)
  expect(markets()).toHaveLength(5)
  expect(plot()).toHaveAttribute("viewBox", "0 0 410 212")
  expect(italy.parentElement?.getAttribute("transform")).not.toBe(projection)
  observer.resize(410, 290)
  expect(italy).toHaveFocus()
  expect(plot()).toHaveAttribute("viewBox", "0 0 410 290")
  unmount()
  expect(observer.disconnect).toHaveBeenCalledOnce()
})

test("a detached plot ignores late sizes after the board remounts", () => {
  const { rerender } = render(map())
  const first = observer
  rerender(<></>)
  expect(first.disconnect).toHaveBeenCalledOnce()
  rerender(map("?market=de"))
  observer.resize(380, 214)
  first.resize(500, 300)
  expect(plot()).toHaveAttribute("viewBox", "0 0 380 214")
  expect(tabStops()[0]).toHaveAccessibleName(/^Germany,/)
})

test("a regional growth map labels only its peers and replaces a pointer preview on keyboard focus", async () => {
  const user = userEvent.setup()
  render(map("?market=de&metric=growth&period=2026-03"))
  expect(plot()).toHaveAccessibleName("Year-over-year growth map, Europe")
  expect(screen.queryByRole("button", { name: /^China,/ })).toBeNull()
  const china = [...plot().querySelectorAll("path")].find((path) => path.getAttribute("d") === world.markets.cn.d)
  expect(china).toBeInTheDocument()
  expect(china?.closest('[aria-hidden="true"]')).not.toBeNull()
  expect(china).not.toHaveAttribute("tabindex")
  const uk = screen.getByRole("button", { name: /^United Kingdom, \+7\.7%/ })
  await user.hover(uk)
  expect(screen.getByText("+7.7%")).toBeVisible()
  const germany = screen.getByRole("button", { name: /^Germany, −31.0%/ })
  act(() => germany.focus())
  expect(screen.getByText("−31.0%")).toBeVisible()
  expect(germany).toHaveAttribute("aria-pressed", "true")
  expect(screen.queryByText("+7.7%")).toBeNull()
})

test.each([
  ["?market=es&period=2024-08", "Spain", "105.02%", "forecast attainment"],
  ["?market=in&product=veltrix", "India", ">105%", "forecast attainment"],
  ["?market=au&product=veltrix&period=2026-03&metric=growth", "Australia", ">+1%", "year-over-year growth"],
])("the selected %s map label and accessible name stay in the same color band", (query, market, value, metric) => {
  render(map(query))
  expect(within(plot()).getByRole("button", { pressed: true })).toHaveAccessibleName(`${market}, ${value} ${metric}`)
  expect(screen.getByText(value)).toBeVisible()
})
