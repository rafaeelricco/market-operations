import { expect, test } from "@playwright/test"

test("Germany's market share agrees between the Markets table and the radar", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/?mode=analyst")
  const markets = page.getByRole("region", { name: "Markets", exact: true })
  await expect(markets.getByRole("row", { name: /Germany/ })).toContainText("8.9%")
  const radar = page.getByRole("region", { name: "Market comparison" })
  await radar.getByRole("button", { name: "Show ranks as a table" }).click()
  await expect(radar.getByRole("row", { name: /Market share/ })).toContainText(/8\.9%\s*#12/)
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

test("a narrow map and list agree on Spain's value above the last threshold", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 })
  await page.goto("/?market=es&period=2024-08")
  const map = page.getByRole("region", { name: "Geography" })
  const spain = map.getByRole("button", { name: "Spain, 105.02% forecast attainment" })
  const highest = map.getByRole("list", { name: "Forecast attainment scale" }).locator("i").last()
  await expect(spain).toHaveAttribute("aria-pressed", "true")
  const index = await spain.evaluate((node) => Array.from(node.parentElement?.querySelectorAll('[role="button"]') ?? []).indexOf(node))
  await expect(map.locator("[data-geo-fills] path").nth(index)).toHaveCSS("fill", await highest.evaluate((node) => getComputedStyle(node).backgroundColor))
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
