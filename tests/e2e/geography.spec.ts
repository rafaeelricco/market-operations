import { expect, test, type Locator, type Page } from "@playwright/test"
import { pointIn } from "./pointer"

const geography = (page: Page): Locator => page.getByRole("region", { name: "Geography" })
const plot = (page: Page): Locator => geography(page).getByRole("group", { name: / map,/ })

function countryPoint(country: Locator): Promise<{ x: number; y: number }> {
  return country.evaluate((path) => {
    const { top, bottom, left, right } = path.getBoundingClientRect()
    for (let y = Math.ceil(top); y < bottom; y++) {
      for (let x = Math.ceil(left); x < right; x++) {
        if (document.elementFromPoint(x, y) === path) return { x, y }
      }
    }
    throw new Error(`No pointer target for ${path.getAttribute("aria-label")}`)
  })
}

test("all thirteen markets have visible fills and readable labels on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 })
  await page.goto("/")
  const map = plot(page)
  await map.scrollIntoViewIfNeeded()
  const countries = map.getByRole("button")
  await expect(countries).toHaveCount(13)
  const swatches = geography(page).getByRole("list", { name: "Forecast attainment scale" }).locator("i")
  const colors = await swatches.evaluateAll((items) => items.map((item) => getComputedStyle(item).backgroundColor))
  expect(new Set(colors).size).toBe(5)
  const fills = await map.locator("[data-geo-fills] path").evaluateAll((items) => items.map((item) => getComputedStyle(item).fill))
  expect(fills).toEqual([0, 0, 0, 1, 1, 2, 3, 3, 3, 3, 3, 3, 4].map((bin) => colors[bin]))
  for (const country of await countries.all()) {
    await expect(country).toBeInViewport()
    await countryPoint(country)
  }
  const toggle = geography(page).getByRole("button", {
    name: /Show markets as a list/,
  })
  await toggle.press("Tab")
  for (const market of await countries.all()) {
    await expect(market).toBeFocused()
    const value = (await market.getAttribute("aria-label"))?.match(/\d+\.\d%/)?.[0]
    if (!value) throw new Error("Market label must include a percentage")
    const label = geography(page).getByText(value, { exact: true }).locator("..")
    await expect(label).toBeVisible()
    const inside = await label.evaluate((node) => {
      const box = node.parentElement?.getBoundingClientRect()
      const rect = node.getBoundingClientRect()
      return box && rect.left >= box.left - 1 && rect.right <= box.right + 1 && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1
    })
    expect(inside).toBe(true)
    await page.keyboard.press("ArrowRight")
  }
  await expect(countries.first()).toBeFocused()
})

test("one tab stop previews values and keeps focus through keyboard selection and regional zoom", async ({ page }) => {
  await page.goto("/")
  const map = plot(page)
  const stop = map.locator('[tabindex="0"]')
  await expect(map).toHaveAccessibleDescription(/13 markets.*arrow keys.*Home and End.*Enter or Space/)
  await geography(page)
    .getByRole("button", { name: /Show markets as a list/ })
    .press("Tab")
  await expect(stop).toHaveCount(1)
  await expect(stop).toBeFocused()
  await expect(stop).toHaveAccessibleName("Germany, 92.2% forecast attainment")
  for (const [key, name] of [
    ["ArrowDown", /^Italy,/],
    ["ArrowUp", /^Germany,/],
    ["End", /^China,/],
    ["ArrowLeft", /^Spain,/],
    ["Home", /^Germany,/],
  ] as const) {
    await page.keyboard.press(key)
    await expect(stop).toBeFocused()
    await expect(stop).toHaveAccessibleName(name)
  }
  await expect(page).toHaveURL("/")
  const germany = map.getByRole("button", { name: /^Germany,/ })
  const firstFill = map.locator("[data-geo-fills] path").first()
  const fill = await firstFill.evaluate((node) => getComputedStyle(node).fill)
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/market=de/)
  await expect(map).toHaveAccessibleName("Forecast attainment map, Europe")
  await expect(map.getByRole("button")).toHaveCount(5)
  await expect(map.getByRole("button", { name: /^China,/ })).toHaveCount(0)
  await expect(germany).toBeFocused()
  await expect(germany).toHaveAttribute("aria-pressed", "true")
  await expect(firstFill).toHaveCSS("fill", fill)
  await page.keyboard.press("Space")
  await expect(page).toHaveURL(/region=eu/)
  await expect(germany).toHaveAttribute("aria-pressed", "false")
  await expect(germany).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(map.locator(":focus")).toHaveCount(0)
  await geography(page).getByRole("button", { name: "Show world" }).click()
  await expect(page).toHaveURL("/")
  await expect(map.getByRole("button")).toHaveCount(13)
})

test("a market selected in the evidence list receives focus on the replacement dashboard map", async ({ page }) => {
  await page.goto("/?market=de&evidence=true")
  const frame = geography(page)
  await frame.getByRole("button", { name: /Show markets as a list/ }).press("Enter")
  await frame.getByRole("button", { name: "Italy", exact: true }).press("Enter")
  await expect(page).toHaveURL(/market=it/)
  await expect(page).not.toHaveURL(/evidence=/)
  await expect(plot(page).getByRole("button", { name: /^Italy,/, pressed: true })).toBeFocused()
})

test("the map preview stays open over its label and can be dismissed without moving focus or drilling", async ({ page }) => {
  await page.goto("/")
  const frame = geography(page)
  const map = plot(page)
  const germany = map.getByRole("button", { name: /^Germany,/ })
  const value = frame.getByText("92.2%", { exact: true })
  await map.scrollIntoViewIfNeeded()
  const { x, y } = await countryPoint(germany)
  await page.mouse.move(x, y)
  await expect(value).toBeVisible()
  const point = await pointIn(value, 0.1, 0.1)
  await page.mouse.move(point.x, point.y, { steps: 12 })
  await expect(value).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(value).toBeHidden()
  await frame.getByRole("button", { name: /Show markets as a list/ }).press("Tab")
  await expect(germany).toBeFocused()
  await expect(value).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(value).toBeHidden()
  await expect(germany).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await expect(map.getByRole("button", { name: /^Italy,/ })).toBeFocused()
  await expect(frame.getByText("93.8%", { exact: true })).toBeVisible()
  await expect(page).toHaveURL("/")
})

test("crossing another country en route to a label keeps the original value until the pointer rests elsewhere", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const start = Date.now()
  await page.clock.install({ time: start })
  await page.goto("/?mode=analyst")
  const map = plot(page)
  await map.scrollIntoViewIfNeeded()
  const italy = await countryPoint(map.getByRole("button", { name: /^Italy,/ }))
  const germany = await countryPoint(map.getByRole("button", { name: /^Germany,/ }))
  const value = geography(page).getByText("93.8%", { exact: true })
  await page.mouse.move(italy.x, italy.y)
  await expect(value).toBeVisible()
  const label = await pointIn(value)
  await page.clock.pauseAt(start + 60_000)
  await page.mouse.move(germany.x, germany.y)
  await page.mouse.move(label.x, label.y, { steps: 12 })
  await page.clock.runFor(500)
  await expect(value).toBeVisible()
  await page.mouse.move(germany.x, germany.y)
  await page.clock.runFor(500)
  await expect(geography(page).getByText("92.2%", { exact: true })).toBeVisible()
  await expect(value).toBeHidden()
})

test("a pointer preview and a list selection share the map's growth values", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/?period=2026-03")
  const frame = geography(page)
  await frame.getByRole("button", { name: "YoY growth" }).click()
  const map = plot(page)
  await expect(map).toHaveAccessibleName("Year-over-year growth map, All regions")
  const britain = map.getByRole("button", {
    name: "United Kingdom, +7.7% year-over-year growth",
  })
  await map.scrollIntoViewIfNeeded()
  const { x, y } = await countryPoint(britain)
  await page.mouse.move(x, y)
  await expect(frame.getByText("+7.7%", { exact: true })).toBeVisible()
  await page.mouse.click(x, y)
  await expect(page).toHaveURL(/market=gb/)
  await expect(britain).toHaveAttribute("aria-pressed", "true")
  const toggle = frame.getByRole("button", { name: /Show markets as a list/ })
  await toggle.click()
  await expect(toggle).toBeFocused()
  const table = frame.getByRole("table", { name: /Year-over-year growth/ })
  const row = table.getByRole("row", { name: /United Kingdom/ })
  await expect(row).toHaveAttribute("aria-current", "true")
  await expect(row).toContainText("+7.7%")
  await table.getByRole("button", { name: "Germany" }).click()
  await expect(page).toHaveURL(/market=de/)
  await expect(table.getByRole("row", { name: /Germany/ })).toContainText("−31.0%")
  await expect(table.getByRole("button", { name: "Germany" })).toHaveAttribute("aria-pressed", "true")
  await toggle.click()
  await expect(toggle).toBeFocused()
  await expect(map.getByRole("button", { pressed: true })).toHaveAccessibleName("Germany, −31.0% year-over-year growth")
})
