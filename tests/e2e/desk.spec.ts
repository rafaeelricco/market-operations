import { expect, test } from "@playwright/test"

test("Escape closes mobile navigation and restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto("/")
  const opener = page.getByRole("button", { name: "Open navigation" })
  const drawer = page.getByRole("complementary", { name: "Main navigation" })
  await opener.click()
  await expect(drawer).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(drawer).toBeHidden()
  await expect(opener).toBeFocused()

  const direct = page.getByRole("button", { name: /^Open panel/ })
  await direct.click()
  const panel = page.getByRole("dialog", { name: "Attention and copilot" })
  await expect(panel).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(panel).toBeHidden()
  await expect(direct).toBeFocused()

  for (const name of ["Copilot", /^Attention/]) {
    await opener.press("Enter")
    await drawer.getByRole("button", { name }).press("Enter")
    await expect(panel).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(opener).toBeFocused()
  }
})

test("stopping, retrying and resetting a streamed answer preserves only the intended turns", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/")
  await page.getByRole("navigation", { name: "Monitor" }).getByRole("button", { name: "Copilot" }).click()
  const composer = page.getByRole("textbox", { name: "Ask the copilot" })
  await composer.fill("Give me a portfolio summary")
  await composer.press("Enter")
  const answers = page.getByRole("article", {
    name: /Answer to: Give me a portfolio summary/,
  })
  await expect(answers).toHaveCount(1)
  await expect(answers).toContainText("AI-generated")
  await page.getByRole("button", { name: "Stop generating" }).click()
  await expect(answers).toContainText("Partial answer")
  await answers.getByRole("button", { name: "Retry" }).click()
  await expect(answers).toHaveCount(2)
  await page.getByRole("button", { name: "New conversation" }).click()
  await expect(answers).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Send question" })).toBeDisabled()
})
