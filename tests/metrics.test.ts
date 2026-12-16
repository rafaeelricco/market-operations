import { describe, expect, test } from "vitest";
import data from "@/data.json";
import { catalog, marketsOf, productsOf, regionsOf } from "@server/catalog";
import { LATEST_PERIOD, PERIODS } from "@domain/ids";
import {
  membersOf,
  metricsOf,
  monthlyMetricsOf,
  productChanges,
  totalsFrom,
} from "@server/metrics";
import { PORTFOLIO, type Place } from "@domain/view";

const germany: Place = { type: "market", id: "de" };
const total = (period: (typeof PERIODS)[number], place: Place = PORTFOLIO) =>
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
      { period: "2026-03", actual: 427196 },
      { period: "2026-02", actual: 566094 },
    ]);
  });

  test("May 2026 portfolio totals", () => {
    expect(
      metricsOf({ place: PORTFOLIO, product: null, period: LATEST_PERIOD }),
    ).toMatchObject({
      actual: 22850419,
      forecast: 22748448,
      units: 103868,
      gap: 101971,
    });
  });

  test("regions, markets and products reconcile with the portfolio in every month", () => {
    for (const period of PERIODS) {
      const sum = (places: Place[]) =>
        places.reduce((n, place) => n + total(period, place), 0);
      expect(
        sum(regionsOf(catalog).map((r) => ({ type: "region", id: r.id }))),
      ).toBe(total(period));
      expect(
        sum(marketsOf(catalog).map((m) => ({ type: "market", id: m.id }))),
      ).toBe(total(period));
      for (const m of marketsOf(catalog)) {
        const place: Place = { type: "market", id: m.id };
        const products = productsOf(catalog).reduce(
          (n, p) => n + metricsOf({ place, product: p.id, period }).actual,
          0,
        );
        expect(products).toBe(total(period, place));
      }
    }
  });

  test("Germany's March 2026 record", () => {
    const march = metricsOf({
      place: germany,
      product: null,
      period: "2026-03",
    });
    expect(march).toMatchObject({
      actual: 1211930,
      forecast: 1314025,
      gap: -102095,
      priorYear: 1757641,
      units: 5524,
    });
    expect(march.actual - total("2026-02", germany)).toBe(-452949);
  });

  test("product changes reconcile to the full monthly change, ignoring a pinned product", () => {
    const changes = productChanges({
      place: germany,
      product: "veltrix",
      period: "2026-03",
    });
    expect(changes?.previous).toBe("2026-02");
    expect(changes?.rows.reduce((n, r) => n + r.delta, 0)).toBe(-452949);
    expect(changes?.rows.every((r) => r.delta < 0)).toBe(true);
    expect(changes?.rows[0]).toMatchObject({
      id: "veltrix",
      current: 427196,
      delta: -138898,
    });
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
