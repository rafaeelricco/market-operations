import { expect, test } from "@playwright/test";

test("drill into Germany and return to the portfolio", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("paragraph").filter({ hasText: "$22,850,419" })).toBeVisible();
  await expect(page.locator("svg").filter({ hasText: "Jun 2024" })).toBeVisible();
  await page.getByLabel("Market", { exact: true }).selectOption("de");
  await expect(page).toHaveURL(/\?market=de$/);
  await expect(page.getByRole("heading", { name: "Germany overview" })).toBeVisible();
  await page.reload();
  await page.getByText("Monthly data").click();
  const march = page.getByRole("row").filter({ hasText: "Mar 2026" });
  await expect(march.getByRole("cell")).toHaveText(["$1,211,930", "$1,314,025"]);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Portfolio overview" })).toBeVisible();
});
