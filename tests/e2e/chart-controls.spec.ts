import { expect, test } from "@playwright/test"

test("a narrow chart can be stepped without targeting individual bars", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 })
  await page.goto("/?mode=analyst&months=24")
  const chart = page.getByRole("region", { name: "Revenue performance" })
  const next = chart.getByRole("button", { name: "Next month" })
  const current = chart.getByRole("button", { name: /, actual /, pressed: true })
  await expect(next).toBeDisabled()
  await chart.getByRole("button", { name: "Previous month" }).click()
  await expect(current).toHaveAccessibleName(/^Apr 2026, actual .*forecast .*prior year /)
  await next.click()
  await expect(current).toHaveAccessibleName(/^May 2026, actual .*forecast .*prior year /)
  await expect(next).toBeDisabled()
  const list = page.getByRole("button", { name: "Show markets as a list" })
  await expect(list.getByText("List", { exact: true })).toBeVisible()
  await list.click()
  await expect(list.getByText("Map", { exact: true })).toBeVisible()
  await expect(page.getByRole("region", { name: "Geography" }).getByRole("table")).toBeVisible()
})

test("actual bars and their legend share a contrasting outline", async ({ page }) => {
  await page.goto("/")
  const revenue = page.getByRole("region", { name: "Revenue performance" })
  const bars = revenue.getByRole("group", { name: /Monthly revenue/ }).locator("path")
  const border = await revenue
    .getByRole("list", { name: "Legend" })
    .getByText("Actual")
    .locator("i")
    .evaluate((mark) => getComputedStyle(mark).borderTopColor)
  await expect(bars.first()).toHaveCSS("stroke", border)
  const [red, green, blue] =
    border.match(/\d+/g)?.map((channel) => {
      const value = Number(channel) / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    }) ?? []
  if (red === undefined || green === undefined || blue === undefined) throw new Error(`Expected RGB, received ${border}`)
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue
  expect(1.05 / (luminance + 0.05)).toBeGreaterThanOrEqual(3)
})

test("the selected month and country keep a visible check in both table alternatives", async ({ page }) => {
  await page.goto("/?market=de&period=2026-03")
  await page.getByRole("button", { name: "Show as table" }).press("Enter")
  await page.getByRole("button", { name: "Show markets as a list" }).press("Enter")
  const revenue = page.getByRole("region", { name: "Revenue performance" }).getByRole("table")
  const map = page.getByRole("region", { name: "Geography" }).getByRole("table")
  const month = revenue.getByRole("button", { name: "Mar 2026" })
  const country = map.getByRole("button", { name: "Germany" })
  await expect(month.locator("svg")).toBeVisible()
  await expect(month).toHaveAttribute("aria-pressed", "true")
  await expect(country.locator("svg")).toBeVisible()
  await revenue.getByRole("button", { name: "Apr 2026" }).press("Enter")
  await expect(month.locator("svg")).toHaveCount(0)
  await expect(month).toHaveAttribute("aria-pressed", "false")
  await expect(revenue.getByRole("button", { name: "Apr 2026" }).locator("svg")).toBeVisible()
  await map.getByRole("button", { name: "France" }).press("Enter")
  await expect(country.locator("svg")).toHaveCount(0)
  await expect(map.getByRole("button", { name: "France" }).locator("svg")).toBeVisible()
})
