import { expect, test } from "@playwright/test";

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
  const fits = await products.evaluate((frame) => {
    const bounds = frame.getBoundingClientRect();
    return [...frame.querySelectorAll("button")].every(
      (button) =>
        button.getBoundingClientRect().right <= bounds.right &&
        button.scrollWidth <= button.clientWidth,
    );
  });
  expect(fits).toBe(true);
});

test("market names stay visible when reading the last column on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/?mode=analyst");
  for (const name of ["Forecast gap by month", "Markets"]) {
    const table = page
      .getByRole("region", { name, exact: true })
      .getByRole("table");
    const result = await table.evaluate((el) => {
      const scroller = el.closest<HTMLElement>(
        '[data-slot="scroll-area-viewport"]',
      )!;
      const heading = el.querySelector('th[scope="row"]')!;
      scroller.scrollLeft = scroller.scrollWidth;
      return {
        offset: scroller.scrollLeft,
        label:
          heading.getBoundingClientRect().left -
          scroller.getBoundingClientRect().left,
      };
    });
    expect(result.offset).toBeGreaterThan(0);
    expect(result.label).toBeGreaterThanOrEqual(0);
    expect(result.label).toBeLessThan(4);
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
    const geometry = await markets.evaluate((section) => {
      const title = section.querySelector("h2")!.getBoundingClientRect();
      const header = section.querySelector("header")!.getBoundingClientRect();
      const filter = section.querySelector("label")!.getBoundingClientRect();
      const toggle = section
        .querySelector('[role="group"]')!
        .getBoundingClientRect();
      return [
        filter.left - header.left,
        filter.left - title.left,
        filter.top - title.bottom,
        header.bottom - filter.bottom,
        toggle.top - filter.top,
      ];
    });
    expect(geometry).toEqual([16, 0, 8, 8, 0]);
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
    return [
      style.height,
      style.borderRadius,
      getComputedStyle(el).borderBottomWidth,
    ];
  });
  expect(divider).toEqual(["1px", "0px", "0px"]);
});

test("figures draw rules only between columns as the grid changes", async ({
  page,
}) => {
  await page.goto("/?mode=analyst");
  const figures = page
    .getByRole("region", { name: "Figures" })
    .locator("dl > div");
  await expect(figures).toHaveCount(6);
  for (const [width, columns] of [
    [320, 2],
    [768, 3],
    [1866, 6],
  ] as const) {
    await page.setViewportSize({ width, height: 812 });
    const borders = await figures.evaluateAll((cells) =>
      cells.map((cell) => getComputedStyle(cell).borderLeftWidth),
    );
    expect(borders).toEqual(
      Array.from({ length: 6 }, (_, i) => (i % columns === 0 ? "0px" : "1px")),
    );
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
