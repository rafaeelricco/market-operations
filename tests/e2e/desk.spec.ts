import { expect, test } from "@playwright/test";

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
