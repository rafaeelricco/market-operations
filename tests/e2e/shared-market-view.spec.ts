import { expect, test, type Page } from "@playwright/test";

const markets = (page: Page) =>
  page.getByRole("region", { name: "Markets", exact: true });
const input = (page: Page) =>
  page.getByRole("searchbox", { name: "Filter markets by name" });
const revenue = (page: Page) =>
  markets(page).getByRole("columnheader", { name: "Revenue", exact: true });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          document.body.dataset.copied = text;
        },
      },
    });
  });
});

test("a copied link reproduces the Watchlist and sort without changing totals", async ({
  page,
  context,
}) => {
  await page.goto("/?mode=analyst&fail=1#desk");
  await expect(
    page.getByRole("region", { name: "Figures", exact: true }),
  ).toContainText("$22,850,419");
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.headers().rsc === "1") requests.push(request.url());
  });
  const history = await page.evaluate(() => window.history.length);
  await markets(page)
    .getByRole("button", { name: "Watchlist", exact: true })
    .click();
  await input(page).fill("Germany");
  await revenue(page).getByRole("button").click();
  await page.getByRole("button", { name: "Copy link to this view" }).click();
  const copy = await page.evaluate(() => document.body.dataset.copied);
  if (!copy) throw new Error("Missing copied link");
  const url = new URL(copy);
  expect(Object.fromEntries(url.searchParams)).toMatchObject({
    fail: "1",
    mode: "analyst",
    show: "watchlist",
    search: "Germany",
    sort: "actual.desc",
  });
  expect(url.hash).toBe("#desk");
  await expect(page).toHaveURL(/sort=actual\.desc/);
  expect(await page.evaluate(() => window.history.length)).toBe(history);
  expect(requests).toEqual([]);
  const fresh = await context.newPage();
  await fresh.goto(copy);
  await expect(input(fresh)).toHaveValue("Germany");
  await expect(markets(fresh).getByRole("row")).toHaveCount(2);
  await expect(
    markets(fresh).getByRole("row", { name: /Germany/ }),
  ).toBeVisible();
  await expect(revenue(fresh)).toHaveAttribute("aria-sort", "descending");
  await expect(
    fresh.getByRole("region", { name: "Figures", exact: true }),
  ).toContainText("$22,850,419");
  await fresh.close();
});

test("typing a space, opening evidence and navigating history preserve the pinned month and table", async ({
  page,
}) => {
  await page.goto("/?mode=analyst&period=2025-06&from=2025-06&months=12");
  await page
    .getByRole("button", { name: "Explain", exact: true })
    .first()
    .click();
  const source = page.getByRole("button", { name: /^Source 2,/ });
  await expect(source).toBeVisible({ timeout: 15000 });
  await input(page).pressSequentially("United K");
  await revenue(page).getByRole("button").click();
  await source.click();
  await expect(
    page.getByRole("region", { name: "Sales record", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/search=United(\+|%20)K/);
  await page.goBack();
  await expect(input(page)).toHaveValue("United K");
  await expect(revenue(page)).toHaveAttribute("aria-sort", "descending");
  await expect(page).toHaveURL(/from=2025-06/);
  await page.goForward();
  await expect(
    page.getByRole("region", { name: "Sales record", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back to Portfolio" }).click();
  await expect(input(page)).toHaveValue("United K");
  await expect(page).toHaveURL(/from=2025-06/);
  await expect(page).toHaveURL(/period=2025-06/);
  await expect(revenue(page)).toHaveAttribute("aria-sort", "descending");
  await page.goBack();
  await expect(
    page.getByRole("region", { name: "Sales record", exact: true }),
  ).toBeVisible();
  await page.goForward();
  await expect(input(page)).toHaveValue("United K");
  await page.reload();
  await expect(
    markets(page).getByRole("row", { name: /United Kingdom/ }),
  ).toBeVisible();
  await expect(markets(page).getByRole("row")).toHaveCount(2);
  await expect(revenue(page)).toHaveAttribute("aria-sort", "descending");
});

test("a refresh keeps the original window in this tab only", async ({
  page,
  context,
}) => {
  await page.goto(
    "/?mode=analyst&product=calyx&region=eu&period=2025-06&from=2025-06&months=6&search=Germany&sort=actual.desc&show=watchlist",
  );
  await page.getByRole("button", { name: "Explain" }).first().click();
  await page
    .getByRole("button", { name: /^Source 2,/ })
    .click({ timeout: 15000 });
  await expect(
    page.getByRole("region", { name: "Sales record", exact: true }),
  ).toContainText("$1,211,930");
  const copy = page.url();
  await expect
    .poll(() => page.evaluate(() => window.history.state?.evidenceOrigin))
    .toContain("from=2025-06");
  await page.reload();
  const back = page.getByRole("button", { name: "Back to Europe" });
  await expect(back).toBeVisible();
  await back.click();
  await expect(input(page)).toHaveValue("Germany");
  await expect(page).toHaveURL(/period=2025-06/);
  await expect(page).toHaveURL(/from=2025-06/);
  await expect(page).toHaveURL(/region=eu/);
  await expect(page).toHaveURL(/product=calyx/);
  await expect(revenue(page)).toHaveAttribute("aria-sort", "descending");
  const separate = await context.newPage();
  await separate.goto(copy);
  await expect(
    separate.getByRole("button", { name: "Back to Germany" }),
  ).toBeVisible();
  await expect(separate).not.toHaveURL(/region=eu|product=calyx|from=2025-06/);
  await separate.close();
});

test("native history and immediate reload both keep the last typed character", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Analyst", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Figures", exact: true }),
  ).toBeVisible();
  await input(page).pressSequentially("United K");
  await page.goBack();
  await expect(page.getByRole("region", { name: "Top movers" })).toBeVisible();
  await page.goForward();
  await expect(input(page)).toHaveValue("United K");
  await input(page).fill("G");
  await input(page).fill("Germany");
  await page.reload();
  await expect(input(page)).toHaveValue("Germany");
});

test("a long burst of search edits keeps history writes bounded and copies the latest value", async ({
  page,
}) => {
  await page.goto("/?mode=analyst");
  await page.evaluate(() => {
    const replace = history.replaceState.bind(history);
    history.replaceState = (...args) => {
      document.body.dataset.writes = String(
        Number(document.body.dataset.writes ?? 0) + 1,
      );
      replace(...args);
    };
  });
  await input(page).pressSequentially("United Kingdom".repeat(8));
  await input(page).fill("Germany");
  await page.getByRole("button", { name: "Copy link to this view" }).click();
  const copy = await page.evaluate(() => document.body.dataset.copied);
  expect(copy).toContain("search=Germany");
  await expect(page).toHaveURL(/search=Germany/);
  const writes = await page.evaluate(() =>
    Number(document.body.dataset.writes),
  );
  expect(writes).toBeLessThan(100);
  await expect(input(page)).toHaveValue("Germany");
});
