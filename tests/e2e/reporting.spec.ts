import { expect, test } from "@playwright/test"

test("Germany's portfolio share differs from its market share", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/?mode=analyst")
  const markets = page.getByRole("region", { name: "Markets", exact: true })
  await expect(markets.getByRole("row", { name: /Germany/ })).toContainText("8.9%")
  await page.getByRole("button", { name: "Show ranks as a table" }).click()
  await expect(page.getByRole("row", { name: /Portfolio share/ })).toContainText("7.3%")
})

test("Markets sorts by gap when a historical month hides market share", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/?mode=analyst")
  const markets = page.getByRole("region", { name: "Markets", exact: true })
  const share = markets.getByRole("columnheader", {
    name: /Mkt share|Market share/,
  })
  await share.getByRole("button").click()
  await expect(share).toHaveAttribute("aria-sort", "descending")
  await page.getByLabel("Reporting month").selectOption("2026-03")
  await expect(share).toHaveCount(0)
  await expect(markets.getByRole("columnheader", { name: "Gap" })).toHaveAttribute("aria-sort", "ascending")
})

test("Markets and Geography agree on Spain's March attainment", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/?mode=analyst")
  await page.getByLabel("Reporting month").selectOption("2026-03")
  await page.getByRole("button", { name: "Show markets as a list" }).click()
  const markets = page.getByRole("region", { name: "Markets", exact: true })
  const geography = page.getByRole("region", { name: "Geography" })
  for (const region of [markets, geography]) {
    const spain = region.getByRole("row", { name: /Spain/ })
    await expect(spain).toContainText("104.8%")
    await expect(spain).toContainText("Met")
  }
})

test("the small US miss in February stays below plan in Geography, Markets and the heatmap", async ({ page }) => {
  await page.goto("/?mode=analyst&market=us&period=2025-02")
  const map = page.getByRole("region", { name: "Geography" })
  await expect(map.getByRole("button", { name: "United States, 99.96% forecast attainment" })).toBeVisible()
  await map.getByRole("button", { name: "Show markets as a list" }).click()
  const markets = page.getByRole("region", { name: "North America markets" })
  for (const region of [markets, map]) {
    const us = region.getByRole("row", { name: /United States/ })
    await expect(us).toContainText("99.96%")
    await expect(us).toContainText("Below")
  }
  await expect(page.getByRole("button", { name: "United States, February 2025, −0.04 pt versus forecast" })).toHaveText("−0.04 pt")
})

test("invalid numeric prefixes do not change the reporting window or alert simulation", async ({ page }) => {
  await page.goto("/?months=6garbage&fail=1x")
  await expect(page.getByRole("button", { name: "12M", exact: true })).toHaveAttribute("aria-pressed", "true")
  await page.getByRole("button", { name: "Set alert", exact: true }).click()
  await expect(page.getByRole("checkbox", { name: "Simulate a failed save" })).not.toBeChecked()
})

test("the map hydrates and redraws when the workspace changes width", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  page.on("console", (message) => {
    if (message.type() === "error" || /hydration/i.test(message.text())) errors.push(message.text())
  })
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto("/")
  const map = page.getByRole("region", { name: "Geography" }).getByRole("group", { name: / map,/ })
  const fits = () =>
    map.evaluate((svg) => {
      const { width, height } = svg.getBoundingClientRect()
      return svg.getAttribute("viewBox") === `0 0 ${Math.round(width)} ${Math.round(height)}`
    })
  await expect.poll(fits).toBe(true)
  const countries = map.getByRole("button")
  await expect(countries).toHaveCount(13)
  const mobile = await map.getAttribute("viewBox")
  for (const width of [1120, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(() => map.getAttribute("viewBox")).not.toBe(mobile)
    await expect.poll(fits).toBe(true)
    await expect(countries).toHaveCount(13)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await page.getByLabel("Region or market").selectOption("eu")
  await expect(page).toHaveURL(/region=eu/)
  await expect(countries).toHaveCount(5)
  await expect(map).toHaveAccessibleName("Forecast attainment map, Europe")
  expect(errors).toEqual([])
})

test("the selected revenue label clears the axis even in the last column", async ({ page }) => {
  await page.goto("/?mode=analyst&region=apac")
  const revenue = page.getByRole("region", { name: "Revenue performance" })
  const label = revenue.getByText("$9.49M", { exact: true }).locator("..")
  const axis = revenue.locator("svg text").filter({ hasText: "$12.00M" })
  await expect(axis).toBeVisible()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  for (const width of [320, 375, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    await expect
      .poll(async () => {
        const right = await label.evaluate((el) => el.getBoundingClientRect().right)
        const left = await axis.evaluate((el) => el.getBoundingClientRect().left)
        return left - right
      })
      .toBeGreaterThanOrEqual(4)
  }
})

test("mobile revenue label points to the selected bar at both edges", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/?months=24")
  const frame = page.getByRole("region", { name: "Revenue performance" })
  const bar = frame.locator('[data-column][aria-pressed="true"]')
  const center = (element: typeof bar) =>
    element.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return rect.left + rect.width / 2
    })
  const pointer = frame.locator("i.rotate-45")
  const distance = async () => Math.abs((await center(pointer)) - (await center(bar)))

  await expect(bar).toHaveAttribute("data-column", "23")
  await expect.poll(distance).toBeLessThan(1)
  await bar.press("Home")
  await expect(bar).toHaveAttribute("data-column", "0")
  await expect.poll(distance).toBeLessThan(1)
})

test("chart switches describe the next action and hide plot instructions", async ({ page }) => {
  await page.goto("/?mode=analyst")
  for (const [name, next] of [
    ["Show as table", "Show revenue chart"],
    ["Show ranks as a table", "Show radar chart"],
    ["Show markets as a list instead of a map", "Show map"],
  ] as const) {
    const control = page.getByRole("button", { name, exact: true })
    await control.click()
    await expect(control).toHaveAttribute("data-tip", next)
    await expect(control).toHaveAttribute("aria-pressed", "true")
  }
  await expect(page.getByText(/#1 at the edge/)).toHaveCount(0)
  await expect(page.getByRole("list", { name: "Legend" })).toHaveCount(0)
})

test("a narrow map and list agree on Spain's value above the last threshold", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 })
  await page.goto("/?market=es&period=2024-08")
  const map = page.getByRole("region", { name: "Geography" })
  const spain = map.getByRole("button", { name: "Spain, 105.02% forecast attainment" })
  const highest = map.getByRole("list", { name: "Forecast attainment scale" }).locator("i").last()
  await expect(spain).toHaveCSS("fill", await highest.evaluate((node) => getComputedStyle(node).backgroundColor))
  await expect(map.getByText("105.02%", { exact: true })).toBeVisible()
  await map.getByRole("button", { name: /Show markets as a list/ }).click()
  await expect(map.getByRole("row", { name: /Spain/ })).toContainText("105.02%")
})

test("a gap just above minus two points keeps its direction in the heatmap cell and accessible name", async ({ page }) => {
  await page.goto("/?mode=analyst&product=veltrix&period=2024-12")
  await expect(page.getByRole("button", { name: "France, December 2024, >−2 pt versus forecast" })).toHaveText(">−2 pt")
})

test("Analyst revenue bars and table distinguish the September 2025 actual from forecast", async ({ page }) => {
  await page.goto("/?mode=analyst")
  const frame = page.getByRole("region", { name: "Revenue performance" })
  const bar = frame.getByRole("button", { name: /^Sep 2025, actual/ })
  await expect(bar).toHaveAccessibleName("Sep 2025, actual $24,659,851, forecast $24,664,798, −$4,947 versus forecast, prior year $23,217,594")
  await bar.hover()
  await expect(frame.getByText("$24,664,798", { exact: true })).toBeVisible()
  await frame.getByRole("button", { name: "Show as table" }).click()
  const row = frame.getByRole("row", { name: /Sep 2025/ })
  await expect(row.getByRole("cell")).toHaveText(["$24,659,851", "$24,664,798", "−$4,947", "$23,217,594", "+6.2%"])
})
