import { expect, test } from "@playwright/test";

test("a narrow chart can be stepped without targeting individual bars", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto("/?mode=analyst&months=24");
  const chart = page.getByRole("region", { name: "Revenue performance" });
  const next = chart.getByRole("button", { name: "Next month" });
  const current = chart.locator('[data-column][aria-pressed="true"]');
  await expect(next).toBeDisabled();
  await chart.getByRole("button", { name: "Previous month" }).click();
  await expect(current).toHaveAttribute("data-column", "22");
  await next.click();
  await expect(current).toHaveAttribute("data-column", "23");
  await expect(next).toBeDisabled();
  const list = page.getByRole("button", { name: "Show markets as a list" });
  await expect(list.getByText("List", { exact: true })).toBeVisible();
  await list.click();
  await expect(list.getByText("Map", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Geography" }).getByRole("table"),
  ).toBeVisible();
});

const comparison = "/?mode=analyst&market=gb&compare=in";
for (const { width, url, title } of [
  { width: 1280, url: comparison, title: "Market comparison" },
  { width: 1440, url: comparison, title: "Market comparison" },
  { width: 1866, url: "/", title: "Products" },
]) {
  test(`Geography aligns with ${title} at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    await page.goto(url);
    const geography = page.getByRole("region", { name: "Geography" });
    await expect(geography.getByRole("group", { name: / map,/ })).toBeVisible();
    const neighbor = page.getByRole("region", { name: title, exact: true });
    const bottom = (frame: typeof geography) =>
      frame.evaluate((el) => el.getBoundingClientRect().bottom);
    await expect
      .poll(async () =>
        Math.abs((await bottom(geography)) - (await bottom(neighbor))),
      )
      .toBeLessThan(2);
    if (title === "Market comparison") {
      const selects = neighbor.getByRole("combobox");
      const top = (el: typeof selects) =>
        el.evaluate((node) => node.getBoundingClientRect().top);
      expect(await top(selects.first())).toBe(await top(selects.last()));
    }
  });
}

test("regional hit targets stay inside the map", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.goto("/?region=eu");
  const plot = page.getByRole("group", {
    name: "Forecast attainment map, Europe",
  });
  await expect(plot.getByRole("button")).toHaveCount(5);
  await plot.scrollIntoViewIfNeeded();
  const outside = await plot.evaluate((svg) => {
    const box = svg.getBoundingClientRect();
    for (let y = 0; y < innerHeight; y += 8) {
      for (let x = 0; x < innerWidth; x += 8) {
        if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom)
          continue;
        const hits = document.elementsFromPoint(x, y);
        if (hits.some((el) => el.matches("path") && svg.contains(el)))
          return { x, y };
      }
    }
    return null;
  });
  expect(outside).toBeNull();
});
