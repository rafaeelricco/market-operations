// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react"
import { NuqsTestingAdapter } from "nuqs/adapters/testing"
import { renderToString } from "react-dom/server"
import { afterEach, assert, expect, test, vi } from "vitest"
import { renderPlot } from "@desk/echarts"
import { Revenue } from "@desk/revenue/revenue-chart"
import { Kpis } from "@desk/kpis"
import { Markets } from "@desk/inline-charts"
import { MarketsFrame } from "@desk/markets"
import { Spark } from "@desk/spark-chart"
import { loadQuery as load, viewOf } from "@desk/query"
import { ViewProvider } from "@desk/use-view"
import { catalog } from "@server/catalog"
import { dollars, formatPeriodLong, percent } from "@domain/format"
import { PERIODS } from "@domain/ids"
import { kpisModel, marketsModel, revenueModel } from "@server/overview"

vi.mock("@desk/markets", { spy: true })
vi.mock("@desk/echarts", { spy: true })

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

test("the revenue chart distinguishes a miss, a gain and an exact forecast match", () => {
  const model = revenueModel(viewOf(load("?months=6")))
  const points = model.points.map((point, i) => {
    const gap = [-100, 100, 0][i]
    return gap === undefined ? point : { ...point, forecast: point.actual - gap, gap }
  })
  const frame = document.createElement("div")
  frame.innerHTML = renderToString(
    <NuqsTestingAdapter searchParams="?months=6">
      <ViewProvider markets={catalog.markets}>
        <Revenue model={{ ...model, points }} />
      </ViewProvider>
    </NuqsTestingAdapter>
  )
  const fills = Array.from(frame.querySelectorAll(".revenue-bars path"), (bar) => bar.getAttribute("fill"))
  expect(fills[model.selected.index]).toBe("var(--color-action)")
  expect(fills.slice(points.length, points.length + 3)).toEqual(["var(--color-negative)", "var(--color-positive)", "var(--color-line-strong)"])
})

const germanyRevenue = [
  "June 2025, $1,914,010. July 2025, $1,999,930. August 2025, $2,074,059.",
  "September 2025, $2,024,639. October 2025, $1,967,231. November 2025, $1,944,465.",
  "December 2025, $1,869,549. January 2026, $1,727,009. February 2026, $1,664,879.",
  "March 2026, $1,211,930. April 2026, $1,657,974. May 2026, $1,676,586.",
].join(" ")

test("KPI trends describe their own year and the selected month in the correct units", () => {
  const query = "?market=de&period=2026-03&months=6"
  render(
    <NuqsTestingAdapter searchParams={query}>
      <ViewProvider markets={catalog.markets}>
        <Kpis model={kpisModel(viewOf(load(query)))} />
      </ViewProvider>
    </NuqsTestingAdapter>
  )

  const trend = (name: string) => within(screen.getByRole("region", { name })).getByRole("img")
  expect(trend("Revenue")).toHaveAccessibleName(
    "Revenue for Germany, 12-month trend, down overall. $1,914,010 in June 2025 to $1,676,586 in May 2026. Low $1,211,930, high $2,074,059. Selected March 2026, $1,211,930."
  )
  expect(trend("Revenue")).toHaveAccessibleDescription(germanyRevenue)
  expect(trend("Forecast attainment")).toHaveAccessibleName(/Forecast attainment for Germany, 12-month trend, up overall.*Low 91\.1%, high 92\.7%.*Selected March 2026, 92\.2%/)
  expect(trend("Forecast attainment")).toHaveAccessibleDescription(/November 2025, 91\.8%\. December 2025, 92\.7%\. January 2026, 92\.6%\./)
  expect(trend("Year over year")).toHaveAccessibleName(/Year-over-year revenue growth for Germany.*Low −31\.0%, high \+0\.4%.*Selected March 2026, −31\.0%/)
  expect(trend("Year over year")).toHaveAccessibleDescription(/June 2025, −2\.2%\. July 2025, \+0\.4%\. August 2025, −0\.6%\./)
  expect(screen.getAllByRole("img")).toHaveLength(3)
})

function renderMarkets(query: string) {
  const model = marketsModel(viewOf(load(query)))
  render(
    <NuqsTestingAdapter searchParams={query}>
      <ViewProvider markets={catalog.markets}>
        <Markets model={model} dense />
      </ViewProvider>
    </NuqsTestingAdapter>
  )
  return model
}

test("each market row retains its button and names its revenue trend at the first month", () => {
  const model = renderMarkets("?market=de&period=2024-06&mode=analyst")
  const months = PERIODS.slice(0, 12).map(formatPeriodLong)
  for (const [index, market] of model.rows.entries()) {
    const row = within(screen.getByRole("row", { name: new RegExp(`^${market.name} `) }))
    expect(row.getByRole("button", { name: market.name })).toHaveAttribute("aria-pressed", String(market.id === model.selected))
    const trend = row.getByRole("img")
    const bar = trend.closest("tr")?.querySelector("use")
    expect(bar?.closest("svg")).toHaveAttribute("viewBox", `0 ${index * 4} 36 4`)
    expect(trend).toHaveAccessibleName(new RegExp(`^${market.name} revenue, 12-month trend`))
    expect(trend).toHaveAccessibleDescription(market.spark.map((value, i) => `${months[i]}, ${dollars(value)}.`).join(" "))
    expect(trend).not.toHaveAttribute("tabindex")
    expect(trend.getAttribute("aria-label")).toContain(
      `in May 2025. Low ${dollars(Math.min(...market.spark))}, high ${dollars(Math.max(...market.spark))}. Selected June 2024, ${dollars(market.actual)}.`
    )
  }
})

test("only the rendered market charts travel with each sortable row", () => {
  renderMarkets("?mode=analyst&sort=marketShare.desc")
  const props = vi.mocked(MarketsFrame).mock.calls[0]?.[0]
  assert.isDefined(props)
  expect(props).not.toHaveProperty("charts")
  expect(props.model).not.toHaveProperty("sparkSelected")
  expect(props.model.rows).toHaveLength(13)
  for (const row of props.model.rows) {
    expect(row).not.toHaveProperty("spark")
    expect(row).not.toHaveProperty("fill")
    expect(row.trend).toBeTruthy()
    expect(row.bar).toBeTruthy()
  }
})

test("a failed market bar and trend keep the figures, summary, monthly values and market button", () => {
  vi.mocked(renderPlot).mockReturnValueOnce(null).mockReturnValueOnce(null)
  renderMarkets("?mode=analyst&market=de&search=Germany")
  const germany = screen.getByRole("row", { name: /^Germany / })
  expect(within(germany).getByRole("button", { name: "Germany" })).toBeEnabled()
  expect(germany.querySelector("use")).toBeNull()
  expect(within(germany).queryByRole("img")).toBeNull()
  expect(germany).toHaveTextContent("92.2%")
  const trend = within(germany).getByRole("cell", { name: /Germany revenue, 12-month trend.*Selected May 2026, \$1,676,586/ })
  expect(trend).toHaveAccessibleName(expect.stringContaining(germanyRevenue))
})

test("equal endpoints with a zero in between describe the range and preserve the zero", () => {
  render(<Spark label="Attainment" values={[80, 0, 80]} selected={1} period="2025-01" format={percent} baseline={100} />)
  const trend = screen.getByRole("img")
  expect(trend).toHaveAccessibleName("Attainment, 3-month trend, no net change. 80.0% in December 2024 to 80.0% in February 2025. Low 0.0%, high 80.0%. Selected January 2025, 0.0%.")
  expect(trend).toHaveAccessibleDescription("December 2024, 80.0%. January 2025, 0.0%. February 2025, 80.0%.")
  expect(trend.querySelector("line")).toHaveAttribute("y1", "3")
  expect(trend.querySelector("path.stroke-lime")).toHaveAttribute("d", "M50,29h0")
})

test.each([
  { values: [5, 5, 5], description: "January 2025, $5. February 2025, $5. March 2025, $5." },
  { values: [5], description: "January 2025, $5." },
])("a flat trend for $values preserves each month and keeps its marker on the line", ({ values, description }) => {
  render(<Spark label="Revenue" values={values} selected={0} period="2025-01" format={dollars} area />)
  const trend = screen.getByRole("img")
  expect(trend).toHaveAccessibleDescription(description)
  expect(trend.querySelector('path[stroke="var(--color-ink)"]')).toHaveAttribute("d", expect.stringMatching(/^M2 29/))
  expect(trend.querySelector("path.stroke-lime")).toHaveAttribute("d", "M2,29h0")
  expect(trend.outerHTML).not.toMatch(/NaN|Infinity/)
})

test("an empty series explains the missing trend without announcing a zero", () => {
  render(<Spark label="Revenue" values={[]} selected={0} period="2026-05" format={dollars} />)
  expect(screen.queryByRole("img")).toBeNull()
  expect(screen.getByText("Revenue trend unavailable.")).toBeInTheDocument()
})
