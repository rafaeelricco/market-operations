import { expect, test } from "@playwright/test";

test("the production reporter publishes numeric Web Vitals without URL or performance entries", async ({
  page,
}) => {
  const samples: unknown[] = [];
  await page.exposeFunction("collectVital", (detail: unknown) => {
    samples.push(detail);
  });
  await page.addInitScript(() => {
    window.addEventListener("market-ops:telemetry", (event) => {
      if (
        event instanceof CustomEvent &&
        "collectVital" in window &&
        typeof window.collectVital === "function"
      )
        window.collectVital(event.detail);
    });
  });
  await page.goto("/?market=de&search=Germany");
  await page
    .getByRole("button", { name: "Set alert", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Market alerts" }),
  ).toBeVisible();
  await expect
    .poll(() => samples)
    .toContainEqual({ type: "vital", name: "FCP", value: expect.any(Number) });
  for (const sample of samples) {
    expect(sample).toEqual({
      type: "vital",
      name: expect.stringMatching(/^(TTFB|FCP|LCP|INP|CLS)$/),
      value: expect.any(Number),
    });
  }
});
