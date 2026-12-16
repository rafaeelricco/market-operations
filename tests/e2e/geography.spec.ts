import { expect, test, type Locator, type Page } from "@playwright/test";

const geography = (page: Page): Locator =>
  page.getByRole("region", { name: "Geography" });
const plot = (page: Page): Locator =>
  geography(page).getByRole("group", { name: / map,/ });

function countryPoint(country: Locator): Promise<{ x: number; y: number }> {
  return country.evaluate((path) => {
    const { top, bottom, left, right } = path.getBoundingClientRect();
    for (let y = Math.ceil(top); y < bottom; y++) {
      for (let x = Math.ceil(left); x < right; x++) {
        if (document.elementFromPoint(x, y) === path) return { x, y };
      }
    }
    throw new Error(`No pointer target for ${path.getAttribute("aria-label")}`);
  });
}

for (const width of [320, 1440]) {
  test(`all thirteen markets have visible fills and readable labels at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const map = plot(page);
    await map.scrollIntoViewIfNeeded();
    const countries = map.getByRole("button");
    await expect(countries).toHaveCount(13);
    const swatches = geography(page)
      .getByRole("list", { name: "Forecast attainment scale" })
      .locator("i");
    const colors = await swatches.evaluateAll((items) =>
      items.map((item) => getComputedStyle(item).backgroundColor),
    );
    expect(new Set(colors).size).toBe(5);
    const fills = await countries.evaluateAll((items) =>
      items.map((item) => getComputedStyle(item).fill),
    );
    expect(fills).toEqual(
      [0, 0, 0, 1, 1, 2, 3, 3, 3, 3, 3, 3, 4].map((bin) => colors[bin]),
    );
    for (const country of await countries.all()) {
      await expect(country).toBeInViewport();
      await countryPoint(country);
    }
    const toggle = geography(page).getByRole("button", {
      name: /Show markets as a list/,
    });
    await toggle.press("Tab");
    for (const market of await countries.all()) {
      await expect(market).toBeFocused();
      const value = (await market.getAttribute("aria-label"))?.match(
        /\d+\.\d%/,
      )?.[0];
      if (!value) throw new Error("Market label must include a percentage");
      const label = geography(page)
        .getByText(value, { exact: true })
        .locator("..");
      await expect(label).toBeVisible();
      const inside = await label.evaluate((node) => {
        const box = node.parentElement?.getBoundingClientRect();
        const rect = node.getBoundingClientRect();
        return (
          box &&
          rect.left >= box.left - 1 &&
          rect.right <= box.right + 1 &&
          rect.top >= box.top - 1 &&
          rect.bottom <= box.bottom + 1
        );
      });
      expect(inside).toBe(true);
      await page.keyboard.press("ArrowRight");
    }
    await expect(countries.first()).toBeFocused();
  });
}

test("one tab stop previews values and keeps focus through keyboard selection and regional zoom", async ({
  page,
}) => {
  await page.goto("/");
  const map = plot(page);
  const stop = map.locator('[tabindex="0"]');
  await expect(map).toHaveAccessibleDescription(
    /13 markets.*arrow keys.*Home and End.*Enter or Space/,
  );
  await geography(page)
    .getByRole("button", { name: /Show markets as a list/ })
    .press("Tab");
  await expect(stop).toHaveCount(1);
  await expect(stop).toBeFocused();
  await expect(stop).toHaveAccessibleName("Germany, 92.2% forecast attainment");
  for (const [key, name] of [
    ["ArrowDown", /^Italy,/],
    ["ArrowUp", /^Germany,/],
    ["End", /^China,/],
    ["ArrowLeft", /^Spain,/],
    ["Home", /^Germany,/],
  ] as const) {
    await page.keyboard.press(key);
    await expect(stop).toBeFocused();
    await expect(stop).toHaveAccessibleName(name);
  }
  await expect(page).toHaveURL("/");
  const germany = map.getByRole("button", { name: /^Germany,/ });
  const fill = await germany.evaluate((node) => getComputedStyle(node).fill);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/market=de/);
  await expect(map).toHaveAccessibleName("Forecast attainment map, Europe");
  await expect(map.getByRole("button")).toHaveCount(5);
  await expect(map.getByRole("button", { name: /^China,/ })).toHaveCount(0);
  await expect(germany).toBeFocused();
  await expect(germany).toHaveAttribute("aria-pressed", "true");
  await expect(germany).toHaveCSS("fill", fill);
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(/region=eu/);
  await expect(germany).toHaveAttribute("aria-pressed", "false");
  await expect(germany).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(map.locator(":focus")).toHaveCount(0);
  await geography(page).getByRole("button", { name: "Show world" }).click();
  await expect(page).toHaveURL("/");
  await expect(map.getByRole("button")).toHaveCount(13);
});

test("a pointer preview and a list selection share the map's growth values", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?period=2026-03");
  const frame = geography(page);
  await frame.getByRole("button", { name: "YoY growth" }).click();
  const map = plot(page);
  await expect(map).toHaveAccessibleName(
    "Year-over-year growth map, All regions",
  );
  const britain = map.getByRole("button", {
    name: "United Kingdom, +7.7% year-over-year growth",
  });
  await map.scrollIntoViewIfNeeded();
  const { x, y } = await countryPoint(britain);
  await page.mouse.move(x, y);
  await expect(frame.getByText("+7.7%", { exact: true })).toBeVisible();
  await page.mouse.click(x, y);
  await expect(page).toHaveURL(/market=gb/);
  await expect(britain).toHaveAttribute("aria-pressed", "true");
  const toggle = frame.getByRole("button", { name: /Show markets as a list/ });
  await toggle.click();
  await expect(toggle).toBeFocused();
  const table = frame.getByRole("table", { name: /Year-over-year growth/ });
  const row = table.getByRole("row", { name: /United Kingdom/ });
  await expect(row).toHaveAttribute("aria-current", "true");
  await expect(row).toContainText("+7.7%");
  await table.getByRole("button", { name: "Germany" }).click();
  await expect(page).toHaveURL(/market=de/);
  await expect(table.getByRole("row", { name: /Germany/ })).toContainText(
    "−31.0%",
  );
  await expect(table.getByRole("button", { name: "Germany" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await toggle.click();
  await expect(toggle).toBeFocused();
  await expect(map.getByRole("button", { pressed: true })).toHaveAccessibleName(
    "Germany, −31.0% year-over-year growth",
  );
});

test("Show world keeps keyboard focus in Geography on the map and in the ranked list", async ({
  page,
}) => {
  await page.goto("/?market=gb");
  const frame = geography(page);
  const world = frame.getByRole("button", { name: "Show world" });
  const britain = plot(page).getByRole("button", { name: /^United Kingdom,/ });
  await world.press("Enter");
  await expect(plot(page).getByRole("button")).toHaveCount(13);
  await expect(britain).toBeFocused();
  await expect(britain).toHaveAttribute("aria-pressed", "false");
  await expect(britain).toHaveAttribute("tabindex", "0");
  await page.keyboard.press("Space");
  await expect(britain).toHaveAttribute("aria-pressed", "true");
  const toggle = frame.getByRole("button", { name: /Show markets as a list/ });
  await toggle.press("Enter");
  const list = frame.getByRole("table");
  await expect(list.getByRole("button")).toHaveCount(5);
  await expect(
    list.getByRole("button", { pressed: true }),
  ).toHaveAccessibleName("United Kingdom");
  const italy = list.getByRole("button", { name: "Italy" });
  await italy.press("Enter");
  await expect(page).toHaveURL(/market=it/);
  await expect(italy).toHaveAttribute("aria-pressed", "true");
  await expect(italy).toBeFocused();
  await world.press("Space");
  await expect(list.getByRole("button")).toHaveCount(13);
  await expect(list.getByRole("button", { pressed: true })).toHaveCount(0);
  await expect(toggle).toBeFocused();
});

test("a pointer preview leaves the keyboard outline on its own country", async ({
  page,
}) => {
  await page.goto("/");
  const frame = geography(page);
  const map = plot(page);
  await map.scrollIntoViewIfNeeded();
  await frame
    .getByRole("button", { name: /Show markets as a list/ })
    .press("Tab");
  const germany = map.getByRole("button", { name: /^Germany,/ });
  const china = map.getByRole("button", { name: /^China,/ });
  await expect(germany).toBeFocused();
  const { x, y } = await countryPoint(china);
  await page.mouse.move(x, y);
  await expect(frame.getByText("106.6%", { exact: true })).toBeVisible();
  await expect(germany).toBeFocused();
  const outlined = await germany.evaluate((path) => {
    const outlines =
      path.closest("svg")?.querySelectorAll('[aria-hidden="true"] path') ?? [];
    return [...outlines].some(
      (outline) =>
        outline.getAttribute("d") === path.getAttribute("d") &&
        getComputedStyle(outline).stroke !== "none" &&
        parseFloat(getComputedStyle(outline).strokeWidth) >= 2,
    );
  });
  expect(outlined).toBe(true);
  await page.mouse.move(0, 0);
  await expect(frame.getByText("92.2%", { exact: true })).toBeVisible();
});
