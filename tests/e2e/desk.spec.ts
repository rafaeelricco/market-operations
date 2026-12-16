import { expect, test } from "@playwright/test";

test("workspace jumps focus the destination and only scroll the board", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1866, height: 860 });
  await page.goto("/");
  const main = page.getByRole("main");
  const nav = page.getByRole("navigation", { name: "Workspace" });
  const top = (element: typeof main) =>
    element.evaluate((el) => el.getBoundingClientRect().top);
  const origin = [await top(main), await top(nav)];
  for (const [link, title] of [
    ["Comparisons", "Market comparison"],
    ["Markets", "Markets"],
    ["Products", "Products"],
    ["Overview", "Portfolio"],
  ] as const) {
    await nav.getByRole("button", { name: link }).press("Enter");
    const heading = main.getByRole("heading", { name: title, exact: true });
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport();
    expect([await top(main), await top(nav)]).toEqual(origin);
    if (link === "Markets") {
      await page.keyboard.press("Tab");
      await expect(page.getByRole("searchbox")).toBeFocused();
    }
  }
  await expect(page).toHaveURL(/mode=analyst/);
  await page.getByRole("button", { name: "Executive" }).click();
  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", { name: "Market comparison" }),
  ).toHaveCount(0);
});

test("copying a link reports a denied clipboard and allows retry", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let denied = true;
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(text: string) {
          if (denied) {
            denied = false;
            throw new Error("Clipboard unavailable");
          }
          document.body.dataset.copied = text;
        },
      },
    });
  });
  await page.goto("/?market=de");
  const copy = page.getByRole("button", { name: "Copy link to this view" });
  await copy.click();
  const error = page
    .getByRole("status")
    .filter({ hasText: "Could not copy link" });
  await expect(error).toBeInViewport();
  await expect(error).not.toHaveCSS("width", "1px");
  await copy.click();
  await expect(
    page.getByRole("status").filter({ hasText: "Link copied" }),
  ).toBeAttached();
  await expect(page.locator("body")).toHaveAttribute("data-copied", page.url());
});
