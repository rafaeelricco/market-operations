import { expect, test } from "vitest";
import data from "@/data.json";
import fixtures from "@/fixtures.json";

function answer(id: string) {
  const fixture = fixtures.fixtures.find((f) => f.id === id);
  if (!fixture) throw new Error(`Missing fixture ${id}`);
  return fixture.answer;
}

const may = data.series.filter((row) => row.period === "2026-05");
type Row = (typeof may)[number];
const total = (rows: Row[], key: "actual" | "priorYear" | "forecast") =>
  rows.reduce((sum, row) => sum + row[key], 0);
const gap = (rows: Row[]) => total(rows, "actual") - total(rows, "forecast");
const amount = (n: number) => "$" + Math.abs(n).toLocaleString("en-US");
const markets = data.markets.map((m) => {
  const rows = may.filter((row) => row.marketId === m.id);
  return { ...m, revenue: total(rows, "actual"), gap: gap(rows) };
});

test("the forecast answer reconciles with the net result and largest individual misses", () => {
  const miss = answer("forecast-miss");
  expect(gap(may)).toBe(101971);
  expect(miss.text).toContain(`${amount(gap(may))} above forecast`);
  expect(miss.text).toContain(amount(total(may, "actual")));
  expect(miss.text).toContain(amount(total(may, "forecast")));
  expect(miss.citations).toContainEqual({ period: "2026-05" });
  for (const market of markets.toSorted((a, b) => a.gap - b.gap).slice(0, 3)) {
    expect(miss.text).toContain(`${market.name} (${amount(market.gap)} below)`);
    expect(miss.citations).toContainEqual({
      marketId: market.id,
      period: "2026-05",
    });
  }
});

test("the long summary cites May totals and the two largest markets", () => {
  const summary = answer("summary-long");
  const growth = (
    (total(may, "actual") / total(may, "priorYear") - 1) *
    100
  ).toFixed(1);
  expect(summary.text).toContain(
    `${amount(total(may, "actual"))}, up ${growth}% year over year and ${amount(gap(may))} above forecast`,
  );
  expect(summary.citations).toContainEqual({ period: "2026-05" });
  const ranking = markets.toSorted((a, b) => b.revenue - a.revenue);
  const largest = ranking[0]!;
  const second = ranking[1]!;
  expect(summary.text).toContain(
    `${largest.name} was the largest market at ${amount(largest.revenue)}`,
  );
  expect(summary.text).toContain(
    `${second.name} followed at ${amount(second.revenue)}`,
  );
  for (const market of [largest, second]) {
    expect(summary.citations).toContainEqual({
      marketId: market.id,
      period: "2026-05",
    });
  }
});

test.each(data.regions)(
  "the summary cites the correct signed $name contribution",
  ({ id, name }) => {
    const members = markets.filter((m) => m.regionId === id);
    const rows = may.filter((r) => members.some((m) => m.id === r.marketId));
    const summary = answer("summary-long");
    const sentence = summary.text.split(/\.\s+/).find((s) => s.includes(name));
    expect(sentence).toContain(amount(gap(rows)));
    expect(sentence).toMatch(gap(rows) > 0 ? /beat|above/ : /below|short/);
    expect(summary.citations).toContainEqual({
      regionId: id,
      period: "2026-05",
    });
  },
);

test("the risk answer separates partial quarter results from snapshot flags", () => {
  const risk = answer("at-risk");
  const quarter = data.series.filter((row) => row.period >= "2026-04");
  expect(risk.text).toContain(`${amount(gap(quarter))} above forecast`);
  expect(risk.citations.slice(0, 2)).toEqual([
    { period: "2026-04" },
    { period: "2026-05" },
  ]);
  for (const market of markets.filter((m) => m.kpis.status !== "on_track")) {
    const claim = risk.text.split(". ").find((s) => s.includes(market.name));
    expect(claim).toContain(market.kpis.status.replace("_", " "));
    expect(risk.citations).toContainEqual({
      marketId: market.id,
      period: "2026-05",
    });
  }
});

test.each(["eu", "apac"])(
  "regional comparison uses ratios of summed dollars for %s",
  (id) => {
    const members = markets.filter((m) => m.regionId === id);
    const rows = may.filter((r) => members.some((m) => m.id === r.marketId));
    const growth = (
      (total(rows, "actual") / total(rows, "priorYear") - 1) *
      100
    ).toFixed(1);
    const attainment = (
      (total(rows, "actual") / total(rows, "forecast")) *
      100
    ).toFixed(1);
    const name = data.regions.find((r) => r.id === id)!.name;
    expect(answer("apac-vs-europe").citations).toContainEqual({
      regionId: id,
      period: "2026-05",
    });
    expect(answer("apac-vs-europe").text).toContain(
      `${name} grew ${growth}% year over year and reached ${attainment}% of forecast`,
    );
  },
);

test("the Germany explanation attributes a measured change without claiming a cause", () => {
  const change = (product?: string) => {
    const rows = data.series.filter(
      (r) => r.marketId === "de" && (!product || r.productId === product),
    );
    return (
      total(
        rows.filter((r) => r.period === "2026-03"),
        "actual",
      ) -
      total(
        rows.filter((r) => r.period === "2026-02"),
        "actual",
      )
    );
  };
  const dip = answer("germany-dip");
  expect(dip.text).toContain(`fell ${amount(change())}`);
  expect(data.products.every((p) => change(p.id) < 0)).toBe(true);
  expect(dip.text).toContain(`Veltrix fell ${amount(change("veltrix"))}`);
  expect(dip.text).toContain("cannot establish why");
});
