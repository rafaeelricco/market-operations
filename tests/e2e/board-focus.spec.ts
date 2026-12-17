import { expect, test } from "@playwright/test"
import { delayBoard } from "./delay-board"

test("jumping to Comparisons waits for the Analyst board and focuses its heading", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/")
  await page.getByRole("button", { name: "Comparisons" }).press("Enter")
  await expect(page.getByRole("heading", { name: "Market comparison" })).toBeFocused()
})

test("a superseded Comparisons jump cannot steal focus on a later mode change", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/")
  const analyst = page.getByRole("button", { name: "Analyst", exact: true })
  const executive = page.getByRole("button", { name: "Executive", exact: true })
  const board = await delayBoard(page)
  try {
    await page.getByRole("button", { name: "Comparisons" }).press("Enter")
    await board.held
    await expect(analyst).toHaveAttribute("aria-pressed", "true")
    await executive.press("Enter")
    await expect(executive).toHaveAttribute("aria-pressed", "true")
  } finally {
    board.release()
  }
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false")
  await expect(page.getByRole("heading", { name: "Market comparison" })).toBeHidden()
  await analyst.press("Enter")
  await expect(page.getByRole("heading", { name: "Market comparison" })).toBeVisible()
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false")
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  await expect(analyst).toBeFocused()
})

test("the second phone citation waits for its figures before focusing the heading", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto("/?region=eu")
  const open = page.getByRole("button", { name: /^Open panel/ })
  await open.press("Enter")
  await page.getByRole("button", { name: "Explain" }).first().press("Enter")
  await page.getByRole("button", { name: /^Source 2,/ }).press("Enter", { timeout: 20000 })
  const record = page.getByRole("region", {
    name: "Sales record",
    exact: true,
  })
  const heading = record.getByRole("heading")
  await expect(heading).toBeFocused()
  await open.press("Enter")
  const board = await delayBoard(page)
  try {
    await page.getByRole("button", { name: /^Source 3,/ }).press("Enter")
    await board.held
    await expect(record).toContainText("$1,211,930")
    await expect(heading).not.toBeFocused()
  } finally {
    board.release()
  }
  await expect(record).toContainText("$427,196")
  await expect(heading).toBeFocused()
})

test("changing the month cancels focus requested for a superseded citation", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/")
  await page.getByRole("button", { name: "Explain" }).first().press("Enter")
  const source = page.getByRole("button", { name: /^Source 2,/ })
  await expect(source).toBeVisible({ timeout: 20000 })
  const board = await delayBoard(page)
  const month = page.getByLabel("Reporting month")
  try {
    await source.press("Enter")
    await board.held
    await month.focus()
    await month.selectOption("2026-02")
  } finally {
    board.release()
  }
  const record = page.getByRole("region", {
    name: "Sales record",
    exact: true,
  })
  await expect(record).toContainText("Germany · Feb 2026")
  await month.focus()
  await month.selectOption("2026-03")
  await expect(record).toContainText("Germany · Mar 2026")
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false")
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  await expect(month).toBeFocused()
})
