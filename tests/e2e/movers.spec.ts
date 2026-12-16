import { expect, test } from "@playwright/test";

test("drill from a regional mover into products and return through history", async ({
  page,
}) => {
  await page.goto("/?region=eu&period=2026-03&product=veltrix&months=6");
  const movers = page.getByRole("region", { name: "Top movers" });
  const products = page.getByRole("combobox", { name: "Product", exact: true });
  await expect(movers.getByRole("button")).toHaveCount(3);
  await movers
    .getByRole("button", { name: /Germany.*−29\.2%.*year over year/ })
    .press("Enter");
  await expect(page).toHaveURL(/market=de/);
  await expect(page).not.toHaveURL(/region=/);
  await expect(products).toHaveValue("veltrix");
  const zephyra = movers.getByRole("button", { name: /Zephyra.*−35\.4%/ });
  await expect(zephyra).toBeFocused();
  await zephyra.press("Space");
  await expect(page).toHaveURL(/product=zephyra/);
  await page.reload();
  await expect(zephyra).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Reporting month")).toHaveValue("2026-03");
  await expect(page).toHaveURL(/months=6/);
  await page.goBack();
  await expect(products).toHaveValue("veltrix");
  await page.goBack();
  await expect(page.getByLabel("Region or market")).toHaveValue("eu");
});

test.describe("touch layouts", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 812 } });

  test("long market names and signed moves fit each touch target", async ({
    page,
  }) => {
    await page.goto("/?region=eu&period=2026-03");
    const movers = page.getByRole("region", { name: "Top movers" });
    const buttons = movers.getByRole("button");
    await expect(buttons).toHaveCount(3);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const fits = await buttons.evaluateAll((items) =>
      items.every(
        (item) =>
          item.clientHeight >= 44 &&
          item.scrollWidth <= item.clientWidth &&
          item.getBoundingClientRect().right <= window.innerWidth,
      ),
    );
    expect(fits).toBe(true);
    await movers.getByRole("button", { name: /United Kingdom.*\+7\.7%/ }).tap();
    await expect(page).toHaveURL(/market=gb/);
    const veltrix = movers.getByRole("button", { name: /Veltrix.*\+10\.1%/ });
    await expect(veltrix).toHaveAttribute("aria-pressed", "false");
    await veltrix.tap();
    await expect(page).toHaveURL(/market=gb/);
    await expect(page).toHaveURL(/product=veltrix/);
    await expect(veltrix).toHaveAttribute("aria-pressed", "true");
    await veltrix.tap();
    await expect(page).not.toHaveURL(/product=/);
  });
});
