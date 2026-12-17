import { expect, test } from "@playwright/test"

test("Products fits exact values on a narrow phone and announces growth", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 })
  await page.goto("/?market=de&period=2026-03&evidence=true")
  const products = page.getByRole("region", { name: "Products" })
  const row = products.getByRole("button", { name: /^Veltrix,/ })
  await expect(row).toHaveAccessibleName(/−29\.2% year over year/)
  await expect(row).toContainText("$427,196")
  await expect(row.getByText("YoY", { exact: true })).toBeVisible()
  await expect(row.getByText("−29.2%")).toBeVisible()
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  const clipped = await products.evaluate((frame) => {
    const { right } = frame.getBoundingClientRect()
    return [...frame.querySelectorAll("button")].filter((button) => button.getBoundingClientRect().right > right || button.scrollWidth > button.clientWidth).map((button) => button.textContent)
  })
  expect(clipped).toEqual([])
})

test("market names stay visible when reading the last column on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto("/?mode=analyst")
  for (const label of ["Forecast gap grid", "Market columns"]) {
    const area = page.getByLabel(label, { exact: true })
    const market = area.locator('th[scope="row"]').first()
    await market.scrollIntoViewIfNeeded()
    const offset = await area.evaluate((node) => {
      node.scrollLeft = node.scrollWidth
      return node.scrollLeft
    })
    expect(offset, label).toBeGreaterThan(0)
    await expect(market).toBeInViewport({ ratio: 1 })
  }
})
