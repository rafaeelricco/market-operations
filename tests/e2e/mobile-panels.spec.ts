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
