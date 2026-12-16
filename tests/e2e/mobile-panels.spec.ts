import { expect, test } from "@playwright/test";

test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });

test("Explain keeps Escape inside the panel and leaves the trigger focused", async ({
  page,
}) => {
  await page.goto("/?market=de");
  const trigger = page.getByRole("button", { name: /^Open panel/ });
  const panel = page.getByRole("dialog", { name: "Attention and copilot" });
  await trigger.tap();
  await panel.getByRole("button", { name: "Explain" }).press("Enter");
  await expect(panel.getByRole("article")).toBeVisible();
  await expect(panel.locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
});
