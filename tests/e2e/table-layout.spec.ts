import { expect, test, type Locator } from "@playwright/test";

const bounds = (element: Locator) =>
  element.evaluate((node) => {
    const { left, top, bottom } = node.getBoundingClientRect();
    return { left, top, bottom };
  });

test("Products fits exact values on a narrow phone and announces growth", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto("/?market=de&period=2026-03&evidence=true");
  const products = page.getByRole("region", { name: "Products" });
  const row = products.getByRole("button", { name: /^Veltrix,/ });
  await expect(row).toHaveAccessibleName(/−29\.2% year over year/);
  await expect(row).toContainText("$427,196");
  await expect(row.getByText("YoY", { exact: true })).toBeVisible();
  await expect(row.getByText("−29.2%")).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const clipped = await products.evaluate((frame) => {
    const { right } = frame.getBoundingClientRect();
    return [...frame.querySelectorAll("button")]
      .filter(
        (button) =>
          button.getBoundingClientRect().right > right ||
          button.scrollWidth > button.clientWidth,
      )
      .map((button) => button.textContent);
  });
  expect(clipped).toEqual([]);
});

test("market names stay visible when reading the last column on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/?mode=analyst");
  for (const label of ["Forecast gap grid", "Market columns"]) {
    const area = page.getByLabel(label, { exact: true });
    const market = area.locator('th[scope="row"]').first();
    const offset = await area.evaluate((node) => {
      node.scrollLeft = node.scrollWidth;
      return node.scrollLeft;
    });
    expect(offset, label).toBeGreaterThan(0);
    const inset = (await bounds(market)).left - (await bounds(area)).left;
    expect(inset, label).toBeGreaterThanOrEqual(0);
    expect(inset, label).toBeLessThan(4);
  }
});

test("the wrapped market filter keeps its inset and focus clearance", async ({
  page,
}) => {
  await page.goto(
    "/?period=2025-10&from=2025-06&mode=analyst&market=gb&compare=in",
  );
  const markets = page.getByRole("region", { name: "Europe markets" });
  await expect(markets).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 812 });
    const header = await bounds(markets.locator("header"));
    const title = await bounds(markets.getByRole("heading"));
    const filter = await bounds(markets.locator("label"));
    const toggle = await bounds(markets.getByRole("group", { name: "Rows" }));
    expect(filter.left, `${width}px inset`).toBe(header.left + 16);
    expect(filter.left).toBe(title.left);
    expect(filter.top).toBe(title.bottom + 8);
    expect(filter.bottom).toBe(header.bottom - 8);
    expect(toggle.top).toBe(filter.top);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(markets.locator("header")).toHaveCSS("height", "44px");
  await markets.getByRole("button", { name: "Watchlist" }).press("Enter");
  await expect(markets.locator(".desk-indicator")).toHaveCSS(
    "transition-duration",
    "0s",
  );
});

test("market fills round only the outer ends and leave dividers straight", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(
    "/?period=2025-10&from=2025-06&mode=analyst&market=gb&compare=in",
  );
  const markets = page.getByRole("region", { name: "Europe markets" });
  const selected = markets.locator('tr[aria-current="true"]');
  const last = markets.locator("tbody tr").last();
  await last.locator("th").hover();
  await expect(last.locator("th")).toHaveCSS(
    "background-color",
    "rgb(247, 247, 247)",
  );
  for (const row of [last, selected]) {
    const first = row.locator("th");
    const end = row.locator("td").last();
    await expect(first).toHaveCSS("border-radius", "6px 0px 0px 6px");
    await expect(end).toHaveCSS("border-radius", "0px 6px 6px 0px");
    await expect(end).toHaveCSS(
      "background-color",
      await first.evaluate((el) => getComputedStyle(el).backgroundColor),
    );
  }
  const divider = await selected.locator("th").evaluate((el) => {
    const style = getComputedStyle(el, "::after");
    return {
      height: style.height,
      radius: style.borderRadius,
      cellBorder: getComputedStyle(el).borderBottomWidth,
    };
  });
  expect(divider).toEqual({ height: "1px", radius: "0px", cellBorder: "0px" });
});

test("figures draw rules only between columns as the grid changes", async ({
  page,
}) => {
  await page.goto("/?mode=analyst");
  const figures = page
    .getByRole("region", { name: "Figures" })
    .locator("dl > div");
  await expect(figures).toHaveCount(6);
  for (const { width, borders } of [
    { width: 320, borders: [0, 1, 0, 1, 0, 1] },
    { width: 768, borders: [0, 1, 1, 0, 1, 1] },
    { width: 1866, borders: [0, 1, 1, 1, 1, 1] },
  ]) {
    await page.setViewportSize({ width, height: 812 });
    const actual = await figures.evaluateAll((cells) =>
      cells.map((cell) => getComputedStyle(cell).borderLeftWidth),
    );
    expect(actual, `${width}px`).toEqual(borders.map((size) => `${size}px`));
  }
});

test.describe("touch layouts", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 812 } });
  test("KPI notes fit and controls use readable input text", async ({
    page,
  }) => {
    await page.goto("/");
    const notes = page.getByRole("group", { name: /Key figures/ }).locator("p");
    await expect(notes).toHaveCount(4);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    expect(
      await notes.evaluateAll((items) =>
        items.every(
          (item) =>
            item.scrollWidth <= item.clientWidth &&
            item.scrollHeight <= item.clientHeight,
        ),
      ),
    ).toBe(true);
    await expect(
      page.getByRole("searchbox", { name: "Filter markets by name" }),
    ).toHaveCSS("font-size", "16px");
  });
});
