import { expect, test } from "@playwright/test"

test.use({ hasTouch: true, viewport: { width: 320, height: 568 } })

test("the first visible panel trigger works when client scripts arrive late", async ({ page }) => {
  const scripts = Promise.withResolvers<void>()
  await page.route("**/_next/static/**/*.js*", async (route) => {
    await scripts.promise
    await route.continue()
  })
  const trigger = page.getByRole("button", { name: /^Open panel/ })
  try {
    await page.goto("/?region=eu", { waitUntil: "commit" })
    await expect(page.getByRole("heading", { name: "Europe", level: 1 })).toBeVisible()
    await expect(trigger).toBeHidden()
  } finally {
    scripts.resolve()
  }
  await trigger.press("Enter")
  await expect(page.getByRole("dialog", { name: "Attention and copilot" })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(trigger).toBeFocused()
})

test("Escape restores the phone opener after the panel docks and floats again", async ({ page }) => {
  await page.goto("/")
  const trigger = page.getByRole("button", { name: /^Open panel/ })
  const panel = page.getByRole("dialog", { name: "Attention and copilot" })
  await trigger.press("Enter")
  await expect(panel).toBeFocused()
  await page.setViewportSize({ width: 1100, height: 720 })
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Hide panel" })).toBeVisible()
  await page.setViewportSize({ width: 320, height: 568 })
  await expect(panel).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(trigger).toBeFocused()
})

test("Escape uses the header when the sidebar opener moves into the closed drawer", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 720 })
  await page.goto("/")
  const trigger = page.getByRole("button", { name: /^Open panel/ })
  await expect(trigger).toBeVisible()
  await page.getByRole("navigation", { name: "Monitor" }).getByRole("button", { name: "Copilot" }).press("Enter")
  await expect(page.getByRole("dialog", { name: "Attention and copilot" })).toBeFocused()
  await page.setViewportSize({ width: 320, height: 568 })
  await page.keyboard.press("Escape")
  await expect(trigger).toBeFocused()
  await expect(page.getByRole("complementary", { name: "Main navigation" })).toBeHidden()
})

test("a citation moves focus out of the phone panel and Back returns it to the dashboard", async ({ page }) => {
  await page.goto("/?region=eu")
  await page.getByRole("button", { name: /^Open panel/ }).press("Enter")
  const panel = page.getByRole("dialog", { name: "Attention and copilot" })
  await panel.getByRole("button", { name: "Explain" }).first().press("Enter")
  await panel.getByRole("button", { name: /^Source 2,/ }).press("Enter", { timeout: 20_000 })
  await expect(panel).toBeHidden()
  const record = page.getByRole("heading", {
    name: "Sales record",
    exact: true,
  })
  await expect(record).toBeFocused()
  await expect(record).toBeInViewport()
  await page.getByRole("button", { name: "Back to Europe" }).press("Enter")
  await expect(page.getByRole("heading", { level: 1, name: "Europe" })).toBeFocused()
  await expect(panel).toBeHidden()
})

test("Explain keeps Escape inside the panel and leaves the trigger focused", async ({ page }) => {
  await page.goto("/?market=de")
  const trigger = page.getByRole("button", { name: /^Open panel/ })
  const panel = page.getByRole("dialog", { name: "Attention and copilot" })
  await trigger.tap()
  await panel.getByRole("button", { name: "Explain" }).press("Enter")
  await expect(panel.getByRole("article")).toBeVisible()
  await expect(panel.locator(":focus")).toHaveCount(1)
  await page.keyboard.press("Escape")
  await expect(panel).toBeHidden()
  await expect(trigger).toBeFocused()
})

test("the touch suggestion fills an editable draft before sending", async ({ page }) => {
  await page.goto("/?market=de")
  await page.getByRole("button", { name: /^Open panel/ }).tap()
  const panel = page.getByRole("dialog", { name: "Attention and copilot" })
  await panel.getByRole("button", { name: "Copilot" }).tap()
  await panel.getByRole("button", { name: /^Use suggested question/ }).tap()
  const draft = panel.getByRole("textbox", { name: "Ask the copilot" })
  await expect(draft).toHaveValue(/Germany/)
  await expect(draft).toBeFocused()
  await expect(panel.getByRole("article")).toHaveCount(0)
})

test("search keeps its close button and actions reachable on a short screen", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Open navigation" }).tap()
  await page.getByRole("button", { name: "Search", exact: true }).tap()
  await page.setViewportSize({ width: 320, height: 250 })
  const dialog = page.getByRole("dialog", { name: "Jump to" })
  await expect(dialog).toBeInViewport({ ratio: 1 })
  const query = dialog.getByRole("combobox")
  await query.press("ArrowUp")
  const action = dialog.getByRole("option", { name: /Set a market alert/ })
  await expect(action).toBeInViewport({ ratio: 1 })
  for (const line of await action.locator("span").all()) {
    expect(await line.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  await query.fill("a")
  await expect(dialog.getByRole("option", { selected: true })).toBeInViewport()
  await dialog.getByRole("button", { name: "Close search" }).tap()
  await expect(dialog).toBeHidden()
})
