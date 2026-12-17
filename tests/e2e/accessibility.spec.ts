import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

async function checkAccess(page: Page) {
  await expect(page.getByRole("main", { includeHidden: true })).toHaveAttribute("aria-busy", "false")
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  })
  await expect(page).toHaveTitle("Market Operations")
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()
  const findings = results.violations.map(({ id, nodes }) => ({
    id,
    nodes: nodes.map(({ target, failureSummary }) => ({
      target,
      failureSummary,
    })),
  }))
  expect(findings).toEqual([])
}

test.use({ reducedMotion: "reduce" })

test("Executive, Copilot citations and the cited sales record pass automated accessibility checks", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/")
  await checkAccess(page)
  await page.getByRole("button", { name: "Explain" }).first().press("Enter")
  const source = page.getByRole("button", { name: /^Open source 3/ })
  await expect(source).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole("complementary", { name: "Attention and copilot" }).getByRole("status")).toHaveText(/Answer ready with high confidence\. \d+ sources available\./)
  await checkAccess(page)
  await source.press("Enter")
  const heading = page.getByRole("heading", {
    name: "Sales record",
    exact: true,
  })
  await expect(heading).toBeFocused()
  await expect(heading).toBeInViewport()
  await expect(page.getByRole("region", { name: "Sales record", exact: true })).toContainText("$427,196")
  await checkAccess(page)
  await page.getByRole("button", { name: "Back to Portfolio" }).press("Enter")
  await expect(source).toBeFocused()
  await expect(source).toBeInViewport()
  await page.getByRole("button", { name: "Hide panel" }).press("Enter")
  await expect(page.getByRole("button", { name: /^Open panel/ })).toBeVisible()
  await checkAccess(page)
})

test("Analyst charts and their table alternatives pass automated accessibility checks", async ({ page }) => {
  await page.setViewportSize({ width: 1120, height: 850 })
  await page.goto("/?mode=analyst&compare=de&compare2=br")
  await checkAccess(page)
  await page
    .getByRole("grid", { name: /market rankings/i })
    .getByRole("gridcell")
    .first()
    .press("ArrowDown")
  await checkAccess(page)
  await page.getByRole("button", { name: /Germany, May 2026, .*versus forecast/ }).scrollIntoViewIfNeeded()
  await checkAccess(page)
  await page.getByRole("button", { name: "Show as table" }).press("Enter")
  await page.getByRole("button", { name: "Show ranks as a table" }).press("Enter")
  await page.getByRole("button", { name: "Show markets as a list" }).press("Enter")
  await checkAccess(page)
})

test("the phone layout and failed alert keep readable, named controls", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 })
  await page.goto("/?market=de&fail=1")
  await checkAccess(page)
  await page.getByRole("button", { name: "Set alert", exact: true }).press("Enter")
  const sheet = page.getByRole("dialog", { name: "Market alerts" })
  await expect(sheet).toBeVisible()
  await expect(sheet).toHaveCSS("transition-property", "none")
  await checkAccess(page)
  await sheet.getByRole("button", { name: "Save alert" }).press("Enter")
  await expect(sheet.getByRole("alert")).toContainText("unavailable")
  await checkAccess(page)
})

test("the revenue sparkline describes every month after navigating from search", async ({ page }) => {
  await page.goto("/?period=2026-03")
  await page.getByRole("button", { name: "Search", exact: true }).press("Enter")
  const input = page.getByRole("combobox", { name: /Jump to/ })
  await input.fill("Germany")
  await checkAccess(page)
  await input.press("Enter")
  const trend = page.getByRole("img", { name: /^Revenue for Germany, 12-month trend/ })
  await expect(trend).toHaveAccessibleName(/Selected March 2026, \$1,211,930/)
  await expect(trend).toHaveAccessibleDescription(/^June 2025, \$1,914,010\..*March 2026, \$1,211,930\..*May 2026, \$1,676,586\.$/)
  await expect(trend).toHaveJSProperty("tabIndex", -1)
})

for (const viewport of [
  { width: 640, height: 512 },
  { width: 320, height: 256 },
]) {
  test(`dashboard, search, citations and alerts reflow at ${viewport.width}px with expanded text spacing`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto("/?mode=analyst&compare=fr&compare2=gb&fail=1")
    await page.addStyleTag({
      content: `* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important }
                p { margin-bottom: 2em !important }`,
    })
    const main = page.getByRole("main")
    await expect(page.getByRole("button", { name: /^Open panel/ })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const figures = main.getByRole("region", { name: "Figures" }).getByRole("definition")
    await expect(figures).toHaveCount(6)
    expect(await figures.evaluateAll((values) => values.filter((value) => value.scrollWidth > value.clientWidth).map((value) => value.textContent))).toEqual([])
    expect(await main.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
    const chart = page.getByRole("region", { name: "Revenue performance" })
    await chart.getByRole("button", { name: "Show as table" }).press("Tab")
    const preview = chart.locator('span[aria-hidden="true"]').filter({ hasText: "May 2026" })
    await expect(preview).toContainText("$22,850,419")
    await expect(preview).toBeInViewport({ ratio: 1 })
    await page.keyboard.press("Escape")
    await page.keyboard.press("Control+k")
    const input = page.getByRole("combobox", { name: /Jump to/ })
    await input.fill("United Kingdom")
    const result = page.getByRole("listbox", { name: "Results" }).getByRole("option", { selected: true, name: /United Kingdom/ })
    await expect(result).toBeInViewport({ ratio: 1 })
    expect(await result.evaluate((option) => [...option.children].every((label) => label.scrollWidth <= label.clientWidth))).toBe(true)
    await input.press("Escape")
    await page.getByRole("button", { name: "Skip to Copilot" }).press("Enter")
    const composer = page.getByRole("textbox", { name: "Ask the copilot" })
    await expect(composer).toBeFocused()
    await expect(composer).toBeInViewport({ ratio: 1 })
    await composer.fill("What happened in Germany?")
    await composer.press("Enter")
    const source = page.getByRole("button", { name: /^Open source 3/ })
    await source.focus()
    await expect(source).toBeInViewport({ ratio: 1 })
    await source.press("Enter")
    const record = page.getByRole("heading", { name: "Sales record", exact: true })
    await expect(record).toBeFocused()
    await expect(record).toBeInViewport({ ratio: 1 })
    await page.getByRole("button", { name: "Back to Portfolio" }).press("Enter")
    await page.getByRole("button", { name: "Set alert", exact: true }).press("Enter")
    const sheet = page.getByRole("dialog", { name: "Market alerts" })
    const threshold = sheet.getByRole("textbox", { name: "Threshold" })
    await threshold.focus()
    await expect(threshold).toBeInViewport({ ratio: 1 })
    await sheet.getByRole("button", { name: "Save alert" }).press("Enter")
    await expect(sheet.getByRole("alert")).toContainText("unavailable")
    await expect(sheet.getByRole("button", { name: "Retry" })).toBeInViewport()
  })
}
