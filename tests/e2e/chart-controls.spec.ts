import { expect, test } from "@playwright/test"

test("a narrow chart can be stepped without targeting individual bars", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 })
  await page.goto("/?mode=analyst&months=24")
  const chart = page.getByRole("region", { name: "Revenue performance" })
  const next = chart.getByRole("button", { name: "Next month" })
  const current = chart.locator('[data-column][aria-pressed="true"]')
  await expect(next).toBeDisabled()
  await chart.getByRole("button", { name: "Previous month" }).click()
  await expect(current).toHaveAttribute("data-column", "22")
  await next.click()
  await expect(current).toHaveAttribute("data-column", "23")
  await expect(next).toBeDisabled()
  const list = page.getByRole("button", { name: "Show markets as a list" })
  await expect(list.getByText("List", { exact: true })).toBeVisible()
  await list.click()
  await expect(list.getByText("Map", { exact: true })).toBeVisible()
  await expect(page.getByRole("region", { name: "Geography" }).getByRole("table")).toBeVisible()
})

test("chart points leave modified arrows to the browser and assistive tools", async ({ page }) => {
  await page.goto("/?mode=analyst")
  const stops = [
    page.locator('[data-column][tabindex="0"]'),
    page.getByRole("grid", { name: /market rankings/i }).locator('[tabindex="0"]'),
    page.locator('[data-geo-market][tabindex="0"]'),
    page.locator('[data-cell][tabindex="0"]'),
    page.getByRole("button", { name: "12M", exact: true }),
  ]
  for (const stop of stops) {
    await stop.focus()
    const allowed = await stop.evaluate((point) => point.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true, bubbles: true, cancelable: true })))
    expect(allowed).toBe(true)
    await expect(stop).toBeFocused()
  }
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

const comparison = "/?mode=analyst&market=gb&compare=in"
for (const { width, url, title } of [
  { width: 1280, url: comparison, title: "Market comparison" },
  { width: 1440, url: comparison, title: "Market comparison" },
  { width: 1866, url: "/", title: "Products" },
]) {
  test(`Geography aligns with ${title} at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 })
    await page.goto(url)
    const geography = page.getByRole("region", { name: "Geography" })
    await expect(geography.getByRole("group", { name: / map,/ })).toBeVisible()
    const neighbor = page.getByRole("region", { name: title, exact: true })
    const bottom = (frame: typeof geography) => frame.evaluate((el) => el.getBoundingClientRect().bottom)
    await expect.poll(async () => Math.abs((await bottom(geography)) - (await bottom(neighbor)))).toBeLessThan(2)
    if (title === "Market comparison") {
      const selects = neighbor.getByRole("combobox")
      const top = (el: typeof selects) => el.evaluate((node) => node.getBoundingClientRect().top)
      expect(await top(selects.first())).toBe(await top(selects.last()))
    }
  })
}

test("regional hit targets stay inside the map", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 1000 })
  await page.goto("/?region=eu")
  const plot = page.getByRole("group", {
    name: "Forecast attainment map, Europe",
  })
  await expect(plot.getByRole("button")).toHaveCount(5)
  await plot.scrollIntoViewIfNeeded()
  const outside = await plot.evaluate((svg) => {
    const box = svg.getBoundingClientRect()
    for (let y = 0; y < innerHeight; y += 8) {
      for (let x = 0; x < innerWidth; x += 8) {
        if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) continue
        const hits = document.elementsFromPoint(x, y)
        if (hits.some((el) => el.matches("path") && svg.contains(el))) return { x, y }
      }
    }
    return null
  })
  expect(outside).toBeNull()
})
