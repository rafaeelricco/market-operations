import { expect, test, type Page } from "@playwright/test";

async function ask(page: Page, question: string) {
  const input = page.getByRole("textbox", { name: "Ask the copilot" });
  await input.fill(question);
  await input.press("Enter");
  const answer = page.getByRole("article", { name: `Answer to: ${question}` });
  await expect(
    answer.getByRole("button", { name: "Copy", exact: true }),
  ).toBeVisible({ timeout: 15_000 });
  return answer;
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?product=calyx&period=2025-07");
  await page
    .getByRole("navigation", { name: "Monitor" })
    .getByRole("button", { name: "Copilot" })
    .click();
});

test("a market name cannot override dates outside the demo", async ({
  page,
}) => {
  await expect(page.getByText(/Dashboard filters don’t change/)).toBeVisible();
  const answer = await ask(page, "Will sales in Germany grow in 2027?");
  await expect(answer).toContainText("No answer");
  await expect(answer).toContainText("May 2026");
  await expect(
    answer.getByRole("region", { name: "Sales records" }),
  ).toHaveCount(0);
  await expect(answer).not.toContainText("High confidence");
});

test("quarter-to-date totals and monthly flags open distinct source records", async ({
  page,
}) => {
  const answer = await ask(
    page,
    "Which markets are at risk this quarter, and why?",
  );
  await expect(answer).toContainText("$121,110 above forecast");
  const record = page.getByRole("region", {
    name: "Sales record",
    exact: true,
  });
  await answer
    .getByRole("button", { name: /^Source 3, United Kingdom/ })
    .click();
  await expect(record).toContainText("At risk");
  await expect(record).toContainText("$2,068,011");
  await expect(page).not.toHaveURL(/product=calyx/);
  await answer.getByRole("button", { name: /^Source 1, Portfolio/ }).click();
  await expect(record).toContainText("Portfolio · Apr 2026");
  await expect(record).not.toContainText("Snapshot");
});

test("a low-confidence explanation links to the net result and a regional comparison cites both ratios", async ({
  page,
}) => {
  const miss = await ask(page, "What is behind the forecast miss?");
  await expect(miss).toContainText("Low confidence");
  await miss.getByRole("button", { name: /^Source 1, Portfolio/ }).click();
  const record = page.getByRole("region", {
    name: "Sales record",
    exact: true,
  });
  await expect(record).toContainText("+$101,971");
  const comparison = await ask(page, "Compare APAC and Europe");
  await comparison.getByRole("button", { name: /^Source 2, Europe/ }).click();
  await expect(record).toContainText("+1.7%");
  await expect(record).toContainText("95.4%");
});
