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
  await checkAccess(page)
  await sheet.getByRole("button", { name: "Save alert" }).press("Enter")
  await expect(sheet.getByRole("alert")).toContainText("unavailable")
  await checkAccess(page)
})
