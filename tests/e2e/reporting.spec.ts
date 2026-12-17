import { expect, test } from "@playwright/test"

test("Germany's portfolio share differs from its market share", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/?mode=analyst")
  const markets = page.getByRole("region", { name: "Markets", exact: true })
  await expect(markets.getByRole("row", { name: /Germany/ })).toContainText("8.9%")
  await page.getByRole("button", { name: "Show ranks as a table" }).click()
  await expect(page.getByRole("row", { name: /Portfolio share/ })).toContainText("7.3%")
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
