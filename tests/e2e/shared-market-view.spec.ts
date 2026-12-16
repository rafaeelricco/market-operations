import { expect, test, type Page } from "@playwright/test";

const markets = (page: Page) =>
  page.getByRole("region", { name: "Markets", exact: true });
const marketFilter = (page: Page) =>
  page.getByRole("searchbox", { name: "Filter markets by name" });
const revenue = (page: Page) =>
  markets(page).getByRole("columnheader", { name: "Revenue", exact: true });
const watchlist = (page: Page) =>
  markets(page).getByRole("button", { name: "Watchlist", exact: true });
const copyButton = (page: Page) =>
  page.getByRole("button", { name: "Copy link to this view" });

async function stubClipboard(
  page: Page,
  firstWrite: "allow" | "deny" = "allow",
) {
  await page.addInitScript((permission) => {
    let denied = permission === "deny";
    let copied = "";
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(text: string) {
          if (denied) {
            denied = false;
            throw new Error("Clipboard unavailable");
          }
          copied = text;
        },
        readText: async () => copied,
      },
    });
  }, firstWrite);
}

async function copyLink(page: Page) {
  await copyButton(page).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Link copied" }),
  ).toBeAttached();
  return page.evaluate(() => navigator.clipboard.readText());
}

test.use({ viewport: { width: 1440, height: 900 } });

test("copying a link reports a denied clipboard and allows retry", async ({
  page,
}) => {
  await stubClipboard(page, "deny");
  await page.goto("/?market=de");
  await copyButton(page).click();
  const error = page
    .getByRole("status")
    .filter({ hasText: "Could not copy link" });
  await expect(error).toBeInViewport();
  await expect(error).not.toHaveCSS("width", "1px");

  expect(await copyLink(page)).toBe(page.url());
});

test("a copied link reproduces the Watchlist and sort without changing totals", async ({
  page,
  context,
}) => {
  await stubClipboard(page);
  await page.goto("/?mode=analyst&fail=1#desk");
  await expect(
    page.getByRole("region", { name: "Figures", exact: true }),
  ).toContainText("$22,850,419");
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.headers().rsc === "1") requests.push(request.url());
  });
  const historyLength = await page.evaluate(() => window.history.length);

  await watchlist(page).click();
  await marketFilter(page).fill("Germany");
  await revenue(page).getByRole("button").click();
  const url = new URL(await copyLink(page));
  expect(Object.fromEntries(url.searchParams)).toMatchObject({
    fail: "1",
    mode: "analyst",
    show: "watchlist",
    search: "Germany",
    sort: "actual.desc",
  });
  expect(url.hash).toBe("#desk");
  await expect(page).toHaveURL(/sort=actual\.desc/);
  expect(await page.evaluate(() => window.history.length)).toBe(historyLength);
  expect(requests).toEqual([]);

  const fresh = await context.newPage();
  await fresh.goto(url.href);
  await expect(watchlist(fresh)).toHaveAttribute("aria-pressed", "true");
  await expect(marketFilter(fresh)).toHaveValue("Germany");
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
  await expect(source).toBeVisible({ timeout: 15_000 });
  const record = page.getByRole("region", {
    name: "Sales record",
    exact: true,
  });

  await marketFilter(page).pressSequentially("United K");
  await revenue(page).getByRole("button").click();
  await source.click();
  await expect(record).toBeVisible();
  await expect(page).toHaveURL(/search=United(\+|%20)K/);

  await page.goBack();
  await expect(marketFilter(page)).toHaveValue("United K");
  await expect(revenue(page)).toHaveAttribute("aria-sort", "descending");
  await expect(page).toHaveURL(/from=2025-06/);
  await page.goForward();
  await expect(record).toBeVisible();
  await page.getByRole("button", { name: "Back to Portfolio" }).click();
  await expect(marketFilter(page)).toHaveValue("United K");
  await expect(page).toHaveURL(/from=2025-06/);
  await expect(page).toHaveURL(/period=2025-06/);
  await expect(revenue(page)).toHaveAttribute("aria-sort", "descending");

  await page.goBack();
  await expect(record).toBeVisible();
  await page.goForward();
  await expect(marketFilter(page)).toHaveValue("United K");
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
    .click({ timeout: 15_000 });
  await expect(
    page.getByRole("region", { name: "Sales record", exact: true }),
  ).toContainText("$1,211,930");
  const evidenceUrl = page.url();
  await expect
    .poll(() => page.evaluate(() => window.history.state?.evidenceOrigin))
    .toContain("from=2025-06");
  await page.reload();
  const back = page.getByRole("button", { name: "Back to Europe" });
  await expect(back).toBeVisible();
  await back.click();
  await expect(marketFilter(page)).toHaveValue("Germany");
  await expect(page).toHaveURL(/period=2025-06/);
  await expect(page).toHaveURL(/from=2025-06/);
  await expect(page).toHaveURL(/region=eu/);
  await expect(page).toHaveURL(/product=calyx/);
  await expect(revenue(page)).toHaveAttribute("aria-sort", "descending");

  const separate = await context.newPage();
  await separate.goto(evidenceUrl);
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
  await marketFilter(page).pressSequentially("United K");
  await page.goBack();
  await expect(page.getByRole("region", { name: "Top movers" })).toBeVisible();
  await page.goForward();
  await expect(marketFilter(page)).toHaveValue("United K");
  await marketFilter(page).fill("G");
  await marketFilter(page).fill("Germany");
  await page.reload();
  await expect(marketFilter(page)).toHaveValue("Germany");
});

test("a long burst of search edits keeps history writes bounded and copies the latest value", async ({
  page,
}) => {
  await stubClipboard(page);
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
  await marketFilter(page).pressSequentially("United Kingdom".repeat(8));
  await marketFilter(page).fill("Germany");
  const url = new URL(await copyLink(page));
  expect(url.searchParams.get("search")).toBe("Germany");
  await expect(page).toHaveURL(/search=Germany/);
  const writes = await page.evaluate(() =>
    Number(document.body.dataset.writes),
  );
  expect(writes).toBeLessThan(100);
  await expect(marketFilter(page)).toHaveValue("Germany");
});
