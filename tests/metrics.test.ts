import { describe, expect, test } from "vitest";
import data from "@/data.json";
import { catalog, marketsOf, productsOf, regionsOf } from "@server/catalog";
import { LATEST_PERIOD, PERIODS, type Period } from "@domain/ids";
import {
  membersOf,
  metricsOf,
  monthlyMetricsOf,
  productChanges,
  totalsFrom,
} from "@server/metrics";
import { PORTFOLIO, type Place } from "@domain/view";

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const germany: Place = { type: "market", id: "de" };
const total = (period: Period, place: Place = PORTFOLIO) =>
  metricsOf({ place, product: null, period }).actual;

describe("totalsFrom", () => {
  test("a missing market-product month fails before any totals are read", () => {
    expect(() => totalsFrom(data.series.slice(1), catalog)).toThrow(
      "data.json: missing facts",
    );
  });

  test("a duplicate cannot hide a missing fact with the same row count", () => {
    const rows = [...data.series.slice(0, 1), ...data.series.slice(0, -1)];
    expect(() => totalsFrom(rows, catalog)).toThrow(
      "data.json: duplicate fact 2024-06/us/veltrix",
    );
  });

  test.each(["marketId", "productId", "period"])(
    "an unknown %s is rejected",
    (field) => {
      const rows = data.series.map((row) => ({ ...row, [field]: "unknown" }));
      expect(() => totalsFrom(rows, catalog)).toThrow("data.json: unknown");
    },
  );
});

describe("metrics", () => {
  test("monthly metrics follow the requested months in the same product scope", () => {
    const scope = { place: germany, product: "veltrix" } as const;
    const months = monthlyMetricsOf(scope, ["2026-03", "2026-02"]);
    expect(months).toMatchObject([
      { period: "2026-03", actual: 427_196 },
      { period: "2026-02", actual: 566_094 },
    ]);
  });

  test("May 2026 portfolio totals", () => {
    expect(
      metricsOf({ place: PORTFOLIO, product: null, period: LATEST_PERIOD }),
    ).toMatchObject({
      actual: 22_850_419,
      forecast: 22_748_448,
      units: 103_868,
      gap: 101_971,
    });
  });

  test.each(PERIODS)("%s regions and markets sum to portfolio revenue", (period) => {
    const regions = regionsOf(catalog).map(({ id }) =>
      total(period, { type: "region", id }),
    );
    const markets = marketsOf(catalog).map(({ id }) =>
      total(period, { type: "market", id }),
    );
    const portfolio = total(period);
    expect(sum(regions)).toBe(portfolio);
    expect(sum(markets)).toBe(portfolio);
  });

  test.each(PERIODS)("product totals match each market in %s", (period) => {
    for (const market of marketsOf(catalog)) {
      const place: Place = { type: "market", id: market.id };
      const products = productsOf(catalog).map(({ id }) =>
        metricsOf({ place, product: id, period }).actual,
      );
      expect(sum(products), market.name).toBe(total(period, place));
    }
  });

  test("Germany's March 2026 record", () => {
    const march = metricsOf({
      place: germany,
      product: null,
      period: "2026-03",
    });
    expect(march).toMatchObject({
      actual: 1_211_930,
      forecast: 1_314_025,
      gap: -102_095,
      priorYear: 1_757_641,
      units: 5524,
    });
    expect(march.actual - total("2026-02", germany)).toBe(-452_949);
  });

  test("product changes reconcile to the full monthly change, ignoring a pinned product", () => {
    const changes = productChanges({
      place: germany,
      product: "veltrix",
      period: "2026-03",
    });
    expect(changes?.previous).toBe("2026-02");
    expect(changes?.rows.reduce((n, r) => n + r.delta, 0)).toBe(-452_949);
    expect(changes?.rows.every((r) => r.delta < 0)).toBe(true);
    expect(changes?.rows[0]).toMatchObject({
      id: "veltrix",
      current: 427_196,
      delta: -138_898,
    });
  });

  test("the first month has no product changes", () => {
    expect(
      productChanges({ place: germany, product: null, period: "2024-06" }),
    ).toBeNull();
  });

  test("members of a place", () => {
    expect(membersOf({ type: "region", id: "eu" })).toEqual([
      "de",
      "gb",
      "fr",
      "it",
      "es",
    ]);
    expect(membersOf(germany)).toEqual(["de"]);
    expect(membersOf(PORTFOLIO)).toHaveLength(13);
  });
});
