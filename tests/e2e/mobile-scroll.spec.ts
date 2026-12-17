import { expect, test, type Locator } from "@playwright/test"

const edges = (element: Locator) =>
  element.evaluate((node) => {
    const { left, right } = node.getBoundingClientRect()
    return { left, right }
  })

async function expectCurrentMonthInView(grid: Locator, name: string) {
  const market = grid.getByRole("columnheader", { name: "Market", exact: true })
  const month = grid.getByRole("columnheader", { name, exact: true })
  await expect(month).toHaveAttribute("aria-current", "date")
  await expect
    .poll(async () => {
      const { left, right } = await edges(month)
      return {
        clearsMarket: left >= (await edges(market)).right,
        fitsGrid: right <= (await edges(grid)).right,
      }
    })
    .toEqual({ clearsMarket: true, fitsGrid: true })
}

test.use({
  viewport: { width: 320, height: 568 },
  hasTouch: true,
  isMobile: true,
})

test("the reporting month clears the pinned column without moving the board", async ({ page }) => {
  await page.goto("/?mode=analyst&months=24")
  const grid = page.getByLabel("Forecast gap grid", { exact: true })
  await expectCurrentMonthInView(grid, "May 2026")
  await expect(page.getByRole("main")).toHaveJSProperty("scrollTop", 0)

  await page.getByLabel("Reporting month").selectOption("2025-10")
  await expect(page).toHaveURL(/period=2025-10/)
  await expectCurrentMonthInView(grid, "October 2025")

  await grid.evaluate((area) => {
    area.scrollLeft = 0
  })
  await expect(grid).toHaveJSProperty("scrollLeft", 0)
  await page.getByLabel("Region or market").selectOption("fr")
  await expect(grid.locator('th[scope="row"]')).toHaveText(["Germany", "United Kingdom", "France", "Italy", "Spain"])
  await expectCurrentMonthInView(grid, "October 2025")
})
