import { expect, test } from "@playwright/test";

test("drill into Germany and return to the portfolio", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Portfolio" }),
  ).toBeVisible();
  await expect(
    page.getByText("$22,850,419").or(page.getByText("$22.85M")).first(),
  ).toBeVisible();

  await page.getByLabel("Region or market").selectOption("de");
  await expect(page).toHaveURL(/\?market=de$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Germany" }),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole("heading", { level: 1, name: "Germany" }),
  ).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole("heading", { level: 1, name: "Portfolio" }),
  ).toBeVisible();
});
