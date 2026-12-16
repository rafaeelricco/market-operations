import { expect, test } from "@playwright/test";

test("Escape closes mobile navigation and restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const opener = page.getByRole("button", { name: "Open navigation" });
  const drawer = page.getByRole("complementary", { name: "Main navigation" });
  await opener.click();
  await expect(drawer).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(opener).toBeFocused();

  const direct = page.getByRole("button", { name: /^Open panel/ });
  await direct.click();
  const panel = page.getByRole("dialog", { name: "Attention and copilot" });
  await expect(panel).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(direct).toBeFocused();

  for (const name of ["Copilot", /^Attention/]) {
    await opener.press("Enter");
    await drawer.getByRole("button", { name }).press("Enter");
    await expect(panel).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
  }
});

test("the header keeps panel controls inside narrow and landscape screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/?mode=analyst&market=gb");
  const header = page.getByRole("banner");
  const panel = header.getByRole("button", { name: /^Open panel/ });
  await expect(panel).toBeInViewport({ ratio: 1 });
  await expect(header.locator("nav svg:visible")).toHaveCount(0);

  await page.setViewportSize({ width: 768, height: 375 });
  await page.goto("/?mode=analyst&market=gb&product=veltrix");
  await expect(panel).toBeInViewport({ ratio: 1 });
  await expect(header.getByText("United Kingdom")).toBeVisible();
  await expect(header.getByText("Veltrix")).toBeVisible();
});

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

test("mobile navigation waits for Analyst and reveals the selected market", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open navigation" }).press("Enter");
  const drawer = page.getByRole("complementary", { name: "Main navigation" });
  await expect(drawer).toHaveCSS("transition-property", "none");
  await drawer.getByRole("button", { name: "Comparisons" }).press("Enter");
  const heading = page.getByRole("heading", { name: "Market comparison" });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await page.getByRole("button", { name: /^Open panel/ }).click();
  const panel = page.getByRole("dialog", { name: "Attention and copilot" });
  await panel.getByRole("button", { name: "France", exact: true }).click();
  await expect(panel).toBeHidden();
  await expect(page).toHaveURL(/market=fr/);
});

test("stopping, retrying and resetting a streamed answer preserves only the intended turns", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Monitor" })
    .getByRole("button", { name: "Copilot" })
    .click();
  const composer = page.getByRole("textbox", { name: "Ask the copilot" });
  await composer.fill("Give me a portfolio summary");
  await composer.press("Enter");
  const answers = page.getByRole("article", {
    name: /Answer to: Give me a portfolio summary/,
  });
  await expect(answers).toHaveCount(1);
  await page.getByRole("button", { name: "Stop generating" }).click();
  await expect(answers).toContainText("Partial answer");
  await answers.getByRole("button", { name: "Retry" }).click();
  await expect(answers).toHaveCount(2);
  await page.getByRole("button", { name: "New conversation" }).click();
  await expect(answers).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Send question" }),
  ).toBeDisabled();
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
