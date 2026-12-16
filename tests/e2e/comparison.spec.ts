import { expect, test } from "@playwright/test";

test("LATAM starts with its peers and a phone can add a distinct third market", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/?mode=analyst&region=latam");
  const frame = page.getByRole("region", { name: "Market comparison" });
  const grid = page.getByLabel("Forecast gap grid", { exact: true });
  const rows = grid.locator('th[scope="row"]');
  await expect(rows).toHaveText(["Brazil", "Mexico"]);
  await expect(frame.getByLabel("First market")).toHaveValue("br");
  await expect(frame.getByLabel("Compare with")).toHaveValue("mx");
  await frame.getByRole("button", { name: "Add comparison" }).press("Enter");
  const third = frame.getByLabel("Third market");
  await expect(third).toBeVisible();
  await expect(
    third.getByRole("option", { name: /Brazil|Mexico/ }),
  ).toHaveCount(0);
  await third.selectOption("gb");
  await expect(page).toHaveURL(/compare2=gb/);
  await expect(frame.getByRole("img")).toHaveAccessibleName(
    /Brazil ranks.*Mexico ranks.*United Kingdom ranks/,
  );
  await expect(
    frame
      .getByLabel("First market")
      .getByRole("option", { name: /Mexico|United Kingdom/ }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Region or market")).toHaveValue("latam");
  await expect(rows).toHaveText(["Brazil", "Mexico"]);
  const clipped = await frame.evaluate((section) => {
    const bounds = section.getBoundingClientRect();
    const elements = section.querySelectorAll("button, select, svg text");
    return [...elements]
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.left < bounds.left || rect.right > bounds.right;
      })
      .map((node) => node.getAttribute("aria-label") ?? node.textContent);
  });
  expect(clipped).toEqual([]);
  await page.reload();
  await expect(third).toHaveValue("gb");
  await frame.getByRole("button", { name: "Remove comparison" }).click();
  await expect(page).not.toHaveURL(/compare2=/);
  await expect(frame.getByRole("combobox")).toHaveCount(2);
  await frame.getByLabel("First market").selectOption("jp");
  await expect(page).toHaveURL(/market=jp/);
  await expect(page).toHaveURL(/compare=mx/);
  await expect(frame.getByLabel("Compare with")).toHaveValue("mx");
});

test("rapid radar edits preserve each choice while the previous board is in flight", async ({
  page,
}) => {
  await page.goto("/?mode=analyst&market=jp&compare=us&compare2=cn");
  const frame = page.getByRole("region", { name: "Market comparison" });
  const held = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route("**/*", async (route) => {
    if (route.request().headers().rsc !== "1") return route.continue();
    const response = await route.fetch();
    held.resolve();
    await release.promise;
    await route.fulfill({ response });
  });

  try {
    await frame.getByLabel("Third market").selectOption("gb");
    await held.promise;
    await frame.getByLabel("Compare with").selectOption("fr");
    await frame.getByLabel("First market").selectOption("de");
  } finally {
    release.resolve();
  }
  await expect(frame.getByRole("img")).toHaveAccessibleName(
    /Germany ranks.*France ranks.*United Kingdom ranks/,
  );
  await expect(page).toHaveURL(/market=de/);
  await expect(page).toHaveURL(/compare=fr/);
  await expect(page).toHaveURL(/compare2=gb/);
});

test("a three-market link shows the same global ranks in the plot and table", async ({
  page,
}) => {
  await page.goto("/?mode=analyst&market=jp&compare=us&compare2=cn");
  const frame = page.getByRole("region", { name: "Market comparison" });
  const chart = frame.getByRole("img");
  await expect(chart).toHaveAccessibleName(
    /Japan ranks Revenue 3.*United States ranks Revenue 2.*China ranks Revenue 1/,
  );
  await expect(chart.locator("polygon[stroke-dasharray]")).toHaveCount(2);
  for (const marker of ["circle", "rect", "path"]) {
    await expect(chart.locator(marker)).toHaveCount(5);
  }
  await frame.getByRole("button", { name: "Show ranks as a table" }).click();
  const table = frame.getByRole("table", { name: /ranks among 13 markets/ });
  await expect(table.getByRole("columnheader")).toHaveText([
    "Measure",
    "Japan",
    "United States",
    "China",
  ]);
  await expect(table.getByRole("cell")).toHaveCount(15);
  const share = table.getByRole("row", { name: /Portfolio share/ });
  await expect(share.getByRole("cell")).toHaveText([
    /12\.7%\s*#3/,
    /12\.9%\s*#2/,
    /16\.5%\s*#1/,
  ]);
  await frame.getByLabel("Compare with").selectOption("gb");
  await expect(page).toHaveURL(/compare=gb/);
  await expect(frame.getByLabel("Third market")).toHaveValue("cn");
  await expect(table.getByRole("columnheader")).toHaveText([
    "Measure",
    "Japan",
    "United Kingdom",
    "China",
  ]);
});

test("a self comparison and a duplicate third market resolve to two distinct markets", async ({
  page,
}) => {
  await page.goto("/?mode=analyst&market=cn&compare=cn&compare2=us");
  const frame = page.getByRole("region", { name: "Market comparison" });
  await expect(frame.getByRole("combobox")).toHaveCount(2);
  await expect(frame.getByLabel("First market")).toHaveValue("cn");
  await expect(frame.getByLabel("Compare with")).toHaveValue("us");
  await expect(
    frame.getByRole("button", { name: "Add comparison" }),
  ).toBeVisible();
});

test("heatmap keyboard focus tracks the market and month across scope and window changes", async ({
  page,
}) => {
  await page.goto("/?mode=analyst&months=24");
  const grid = page.getByLabel("Forecast gap grid", { exact: true });
  const stop = grid.locator('[tabindex="0"]');
  await expect(grid.locator('th[scope="row"]')).toHaveCount(13);
  await grid
    .getByRole("button", { name: /^Japan, May 2026/ })
    .press("ArrowLeft");
  await expect(stop).toHaveAccessibleName(/^Japan, April 2026/);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/market=jp/);
  await expect(page).toHaveURL(/period=2026-04/);
  await expect(grid.locator('th[scope="row"]')).toHaveText([
    "Japan",
    "China",
    "India",
    "Australia",
  ]);
  await expect(stop).toHaveCount(1);
  await expect(stop).toBeFocused();
  await expect(stop).toHaveAttribute("aria-pressed", "true");
  await expect(stop).toHaveAccessibleName(/^Japan, April 2026/);
  await page.keyboard.press("Home");
  await expect(stop).toHaveAccessibleName(/^Japan, June 2024/);
  await page.keyboard.press("End");
  await expect(stop).toHaveAccessibleName(/^Japan, May 2026/);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(stop).toHaveAccessibleName(/^China, March 2026/);
  await page.getByRole("button", { name: "6M", exact: true }).click();
  await expect(grid.getByRole("button")).toHaveCount(4 * 6);
  await expect(stop).toHaveAccessibleName(/^China, March 2026/);
  await page.getByLabel("Reporting month").selectOption("2024-08");
  await expect(stop).toHaveAccessibleName(/^China, August 2024/);
  await page.getByLabel("Region or market").selectOption("latam");
  await expect(stop).toHaveCount(1);
  await expect(stop).toHaveAccessibleName(/^Brazil, August 2024/);
});
