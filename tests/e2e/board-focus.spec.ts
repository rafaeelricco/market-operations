import { expect, test, type Page } from "@playwright/test";

async function delayBoard(page: Page) {
  const held = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route("**/*", async (route) => {
    if (route.request().headers().rsc !== "1") return route.continue();
    const response = await route.fetch();
    held.resolve();
    await release.promise;
    await route.fulfill({ response });
  });
  return { held: held.promise, release: release.resolve };
}

test("the second phone citation waits for its figures before focusing the heading", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/?region=eu");
  const open = page.getByRole("button", { name: /^Open panel/ });
  await open.press("Enter");
  await page.getByRole("button", { name: "Explain" }).first().press("Enter");
  await page
    .getByRole("button", { name: /^Source 2,/ })
    .press("Enter", { timeout: 20000 });
  const record = page.getByRole("region", {
    name: "Sales record",
    exact: true,
  });
  const heading = record.getByRole("heading");
  await expect(heading).toBeFocused();
  await open.press("Enter");
  const board = await delayBoard(page);
  try {
    await page.getByRole("button", { name: /^Source 3,/ }).press("Enter");
    await board.held;
    await expect(record).toContainText("$1,211,930");
    await expect(heading).not.toBeFocused();
  } finally {
    board.release();
  }
  await expect(record).toContainText("$427,196");
  await expect(heading).toBeFocused();
});

test("returning after browser history never focuses a different citation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Explain" }).first().press("Enter");
  const march = page.getByRole("button", { name: /^Source 2,/ });
  await march.press("Enter", { timeout: 20000 });
  const record = page.getByRole("region", {
    name: "Sales record",
    exact: true,
  });
  await expect(record).toContainText("$1,211,930");
  await page.getByRole("button", { name: /^Source 3,/ }).press("Enter");
  await expect(record).toContainText("$427,196");
  await page.goBack();
  await expect(record).toContainText("$1,211,930");
  await page.getByRole("button", { name: "Back to Portfolio" }).press("Enter");
  await expect(record).toHaveCount(0);
  await expect(march).toBeFocused();
});

test("a regional response that removes the focused country returns focus to the selection", async ({
  page,
}) => {
  await page.goto("/");
  const map = page.getByRole("group", { name: /attainment map,/ });
  const germany = map.getByRole("button", { name: /^Germany,/ });
  const board = await delayBoard(page);
  try {
    await germany.press("Enter");
    await board.held;
    await page.keyboard.press("End");
    await expect(map.getByRole("button", { name: /^China,/ })).toBeFocused();
  } finally {
    board.release();
  }
  await expect(germany).toHaveAttribute("aria-pressed", "true");
  await expect(germany).toBeFocused();
});

for (const mode of ["executive", "analyst"]) {
  test(`choosing a country from evidence keeps focus when the ${mode} board replaces the map`, async ({
    page,
  }) => {
    await page.goto(`/?market=de&period=2026-03&evidence=true&mode=${mode}`);
    const italy = page
      .getByRole("group", { name: /attainment map,/ })
      .getByRole("button", { name: /^Italy,/ });
    await italy.press("Enter");
    await expect(page).not.toHaveURL(/evidence=true/);
    await expect(italy).toHaveAttribute("aria-pressed", "true");
    await expect(italy).toBeFocused();
    await expect(italy).toBeInViewport();
  });
}

test("leaving a cited record through Show world in the list keeps a keyboard target", async ({
  page,
}) => {
  await page.goto("/?market=de&evidence=true");
  const geography = page.getByRole("region", { name: "Geography" });
  await geography
    .getByRole("button", { name: /Show markets as a list/ })
    .press("Enter");
  await expect(geography.getByRole("table")).toBeVisible();
  await geography.getByRole("button", { name: "Show world" }).press("Enter");
  await expect(
    geography.getByRole("group", { name: /map, All regions/ }),
  ).toBeVisible();
  await expect(
    geography.locator('[data-geo-market][tabindex="0"]'),
  ).toBeFocused();
});

test("changing the month cancels focus requested for a superseded citation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Explain" }).first().press("Enter");
  const source = page.getByRole("button", { name: /^Source 2,/ });
  await expect(source).toBeVisible({ timeout: 20000 });
  const board = await delayBoard(page);
  const month = page.getByLabel("Reporting month");
  try {
    await source.press("Enter");
    await board.held;
    await month.focus();
    await month.selectOption("2026-02");
  } finally {
    board.release();
  }
  const record = page.getByRole("region", {
    name: "Sales record",
    exact: true,
  });
  await expect(record).toContainText("Germany · Feb 2026");
  await month.focus();
  await month.selectOption("2026-03");
  await expect(record).toContainText("Germany · Mar 2026");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect(month).toBeFocused();
});
