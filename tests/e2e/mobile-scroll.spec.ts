import { expect, test } from "@playwright/test";

test.describe("phone scrolling", () => {
  test.use({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });

  test("the reporting month clears the pinned column without moving the board", async ({
    page,
  }) => {
    await page.goto("/?mode=analyst&months=24");
    const grid = page.getByLabel("Forecast gap grid", { exact: true });
    const visibleMonth = (label: string) =>
      grid
        .getByRole("columnheader", { name: label, exact: true })
        .evaluate((month) => {
          const area = month.closest<HTMLElement>(
            '[data-slot="scroll-area-viewport"]',
          )!;
          const heading = month.closest("tr")!.cells[0]!;
          const bounds = month.getBoundingClientRect();
          return (
            month.getAttribute("aria-current") === "date" &&
            bounds.left >= heading.getBoundingClientRect().right &&
            bounds.right <= area.getBoundingClientRect().right
          );
        });
    await expect.poll(() => visibleMonth("May 2026")).toBe(true);
    await expect(page.getByRole("main")).toHaveJSProperty("scrollTop", 0);
    await expect(
      grid.locator("..").locator('[data-slot="scroll-area-scrollbar"]'),
    ).toHaveCount(2);
    await expect(
      grid.locator("..").locator('[data-slot="scroll-area-scrollbar"]:visible'),
    ).toHaveCount(0);
    await page.getByLabel("Reporting month").selectOption("2025-10");
    await expect(page).toHaveURL(/period=2025-10/);
    await expect.poll(() => visibleMonth("October 2025")).toBe(true);
    await grid.evaluate((area) => {
      area.scrollLeft = 0;
    });
    await expect(grid).toHaveJSProperty("scrollLeft", 0);
    await page.getByLabel("Region or market").selectOption("fr");
    await expect(grid.locator('th[scope="row"]')).toHaveText([
      "Germany",
      "United Kingdom",
      "France",
      "Italy",
      "Spain",
    ]);
    await expect.poll(() => visibleMonth("October 2025")).toBe(true);
  });

  test("keyboard sorting reveals the complete control next to pinned names", async ({
    page,
  }) => {
    await page.goto("/?mode=analyst");
    const table = page.getByLabel("Market columns", { exact: true });
    await table.getByRole("button", { name: "Market", exact: true }).focus();
    for (const name of ["Revenue", "Forecast", "Gap", "Prior year"]) {
      await page.keyboard.press("Tab");
      const target = table.getByRole("button", { name, exact: true });
      await expect(target).toBeFocused();
      await expect(target).toBeInViewport({ ratio: 1 });
      const overlap = await target.evaluate(
        (button) =>
          button.getBoundingClientRect().left <
          button.closest("tr")!.cells[0]!.getBoundingClientRect().right,
      );
      expect(overlap).toBe(false);
    }
  });

  test("filtering a scrolled search list reveals the first match", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto("/");
    await page.getByRole("button", { name: "Open navigation" }).tap();
    const search = page.getByRole("button", { name: "Search", exact: true });
    await expect(search).toHaveCSS("height", "32px");
    await search.tap();
    await expect(page.getByRole("dialog", { name: "Jump to" })).toBeInViewport({
      ratio: 1,
    });
    const field = page.getByRole("combobox", { name: /Jump to/ });
    const list = page.getByRole("listbox");
    await field.press("ArrowUp");
    await expect
      .poll(() => list.evaluate((el) => el.scrollTop))
      .toBeGreaterThan(0);
    await field.fill("a");
    await expect(list).toHaveJSProperty("scrollTop", 0);
    await expect(list.getByRole("option", { selected: true })).toBeInViewport({
      ratio: 1,
    });
  });

  test("a save reveals its outcome and keeps retry reachable", async ({
    page,
  }) => {
    await page.goto("/?market=de&fail=1");
    await page.getByRole("button", { name: "Set alert", exact: true }).tap();
    const dialog = page.getByRole("dialog", { name: "Market alerts" });
    const save = dialog.getByRole("button", { name: "Save alert" });
    await save.tap();
    const retry = dialog.getByRole("button", { name: "Retry" });
    await expect(retry).toBeInViewport({ ratio: 1 });
    await retry.tap();
    await expect(dialog.getByRole("status")).toBeInViewport({ ratio: 1 });
    await save.tap();
    await expect(dialog.getByText(/You already watch/)).toBeInViewport({
      ratio: 1,
    });
  });
});

test("a fine pointer can drag the horizontal thumb without scrolling the board", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=analyst&market=fr");
  const section = page.getByRole("region", { name: "Europe markets" });
  const area = section.getByLabel("Market columns", { exact: true });
  const thumb = section.locator(
    '[data-slot="scroll-area-thumb"][data-orientation="horizontal"]',
  );
  await area.scrollIntoViewIfNeeded();
  await area.hover();
  await expect(thumb).toBeVisible();
  const start = (await thumb.boundingBox())!;
  const main = page.getByRole("main");
  const top = await main.evaluate((el) => el.scrollTop);
  await page.mouse.move(start.x + 10, start.y + 3);
  await page.mouse.down();
  await page.mouse.move(start.x + 80, start.y + 3, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(() => area.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(100);
  await expect(main).toHaveJSProperty("scrollTop", top);
});
