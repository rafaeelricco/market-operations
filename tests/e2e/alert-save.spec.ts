import { expect, test } from "@playwright/test";

test("invalid alerts stay editable and a double click saves one valid rule", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1120, height: 850 });
  await page.goto("/?market=de");
  const opener = page.getByRole("button", { name: "Set alert", exact: true });
  await opener.click();
  const sheet = page.getByRole("dialog", { name: "Market alerts" });
  const threshold = sheet.getByRole("textbox", { name: "Threshold" });
  const save = sheet.getByRole("button", { name: "Save alert" });
  const rules = sheet.getByRole("list", { name: "Active alerts" });

  await threshold.fill("180");
  await threshold.press("Enter");
  await expect(threshold).toHaveAccessibleDescription(
    "Choose a value from 50.0% to 150.0%",
  );
  await expect(threshold).toHaveAttribute("aria-invalid", "true");
  await expect(rules).toHaveCount(0);

  await threshold.fill("90");
  await save.dblclick();
  await expect(sheet.getByRole("status")).toHaveText(
    "Saved. Germany · forecast attainment below 90.0%.",
  );
  await expect(rules.getByRole("listitem")).toHaveCount(1);
  await threshold.fill("80");
  await save.click();
  const scope = sheet.getByRole("combobox", { name: "Scope" });
  await expect(scope).toBeFocused();
  await expect(scope).toHaveAccessibleDescription(/You already watch/);
  await expect(rules.getByRole("listitem")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
});

test.describe("short phone", () => {
  test.use({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });

  test("saving reveals the rule, rolls it back and retries the original after edits", async ({
    page,
  }) => {
    const start = Date.now();
    await page.clock.install({ time: start });
    await page.goto("/?market=de&fail=1");
    await page.getByRole("button", { name: "Set alert", exact: true }).tap();
    const sheet = page.getByRole("dialog", { name: "Market alerts" });
    const threshold = sheet.getByRole("textbox", { name: "Threshold" });
    const status = sheet.getByRole("status");
    const rows = sheet
      .getByRole("list", { name: "Active alerts" })
      .getByRole("listitem");
    const original = "Germany · forecast attainment below 95.0%";
    await expect(
      sheet.getByRole("checkbox", { name: "Simulate a failed save" }),
    ).toBeChecked();
    await page.clock.pauseAt(start + 60_000);

    await sheet.getByRole("button", { name: "Save alert" }).tap();
    await page.clock.runFor(120);
    await expect(rows).toContainText("Saving…");
    await expect(rows).toBeInViewport({ ratio: 1 });
    await expect(status).toHaveText(`Saving… ${original}.`);
    await expect(threshold).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeVisible();

    await page.clock.runFor(330);
    await expect(sheet.getByRole("alert")).toContainText("unavailable");
    await expect(rows).toHaveCount(0);
    await expect(threshold).toHaveValue("95");
    const retry = sheet.getByRole("button", { name: "Retry" });
    await expect(retry).toBeInViewport({ ratio: 1 });
    await threshold.fill("80");
    await retry.tap();
    await expect(rows).toContainText(original);
    await expect(rows).toContainText("Saving…");
    await expect(rows).toBeInViewport({ ratio: 1 });

    await page.clock.runFor(450);
    await expect(status).toHaveText(`Saved. ${original}.`);
    await expect(status).toBeInViewport({ ratio: 1 });
    await expect(rows).toHaveCount(1);
    await expect(
      rows.getByRole("button", { name: `Remove ${original}` }),
    ).toBeEnabled();
    await expect(threshold).toHaveValue("80");
  });
});
