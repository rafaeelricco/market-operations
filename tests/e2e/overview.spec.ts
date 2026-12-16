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

test("explain Germany, open a cited month and go back", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Explain" }).first().click();
  const source = page.getByRole("button", { name: /^Source 2,/ });
  await expect(source).toBeVisible({ timeout: 20_000 });

  await source.click();
  await expect(page).toHaveURL(/market=de/);
  await expect(page).toHaveURL(/period=2026-03/);
  await expect(page).toHaveURL(/evidence=true/);
  const record = page.getByRole("region", {
    name: "Sales record",
    exact: true,
  });
  await expect(record.getByRole("heading")).toBeFocused();
  await expect(record.getByText("$1,211,930")).toBeVisible();
  await expect(record.getByText("$1,314,025")).toBeVisible();
  await expect(source).toHaveAttribute("aria-current", /.+/);
  await source.press("Enter");
  await expect(record.getByRole("heading")).toBeFocused();

  await page.getByRole("button", { name: /^Back to/ }).click();
  await expect(page).not.toHaveURL(/evidence/);
  await expect(source).toBeFocused();
  await expect(
    page.getByRole("heading", { level: 1, name: "Portfolio" }),
  ).toBeVisible();
});

test("evidence remembers its origin across history and keeps the current mode", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?region=eu&product=calyx&months=6");
  await page.getByRole("button", { name: "Explain" }).first().click();
  const source = page.getByRole("button", { name: /^Source 2,/ });
  await source.click({ timeout: 20_000 });
  await expect(page).toHaveURL(/evidence=true/);
  await page.getByRole("button", { name: "Analyst" }).click();
  await expect(page).toHaveURL(/mode=analyst/);
  await page.getByLabel("Reporting month").selectOption("2026-02");
  await expect(page).toHaveURL(/period=2026-02/);
  const back = page.getByRole("button", { name: "Back to Europe" });
  await back.click();
  await expect(page).not.toHaveURL(/evidence/);
  await expect(page.getByLabel("Region or market")).toHaveValue("eu");
  await expect(
    page.getByRole("combobox", { name: "Product", exact: true }),
  ).toHaveValue("calyx");
  await expect(page).toHaveURL(/mode=analyst/);
  await page.goBack();
  await expect(back).toBeVisible();
  await page.goBack();
  await expect(page).not.toHaveURL(/mode=analyst/);
  await expect(back).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/period=2026-02/);
  await back.click();
  await expect(page).toHaveURL(/region=eu/);
});

test("a direct evidence link returns to its own market", async ({ page }) => {
  await page.goto("/?market=de&period=2026-03&evidence=true");
  await page.getByRole("button", { name: "Back to Germany" }).click();
  await expect(page).not.toHaveURL(/evidence/);
  await expect(
    page.getByRole("heading", { name: "Germany", level: 1 }),
  ).toBeFocused();
  await expect(page.getByLabel("Region or market")).toHaveValue("de");
  await expect(page.getByLabel("Reporting month")).toHaveValue("2026-03");
});
