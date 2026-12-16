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

test("the touch suggestion fills an editable draft before sending", async ({
  page,
}) => {
  await page.goto("/?market=de");
  await page.getByRole("button", { name: /^Open panel/ }).tap();
  const panel = page.getByRole("dialog", { name: "Attention and copilot" });
  await panel.getByRole("button", { name: "Copilot" }).tap();
  await panel.getByRole("button", { name: /^Use suggested question/ }).tap();
  const draft = panel.getByRole("textbox", { name: "Ask the copilot" });
  await expect(draft).toHaveValue(/Germany/);
  await expect(draft).toBeFocused();
  await expect(panel.getByRole("article")).toHaveCount(0);
});

test("search keeps its close button and actions reachable on a short screen", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open navigation" }).tap();
  await page.getByRole("button", { name: "Search", exact: true }).tap();
  await page.setViewportSize({ width: 320, height: 250 });
  const dialog = page.getByRole("dialog", { name: "Jump to" });
  await expect(dialog).toBeInViewport({ ratio: 1 });
  const query = dialog.getByRole("combobox");
  await query.press("ArrowUp");
  const action = dialog.getByRole("option", { name: /Set a market alert/ });
  await expect(action).toBeInViewport({ ratio: 1 });
  for (const line of await action.locator("span").all()) {
    expect(await line.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
  }
  await query.fill("a");
  await expect(dialog.getByRole("option", { selected: true })).toBeInViewport();
  await dialog.getByRole("button", { name: "Close search" }).tap();
  await expect(dialog).toBeHidden();
});
