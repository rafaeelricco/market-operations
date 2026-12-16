import { describe, expect, test } from "vitest";
import {
  bridgeAxis,
  bridgeCaption,
  bridgeModel,
  heatmapModel,
  mapModel,
  radarModel,
  radarPair,
  ranksOf,
  recordModel,
} from "@server/analysis";
import { heatStep } from "@domain/scales";
import { MARKET_IDS, PERIODS } from "@domain/ids";
import { viewOf } from "@desk/query";
import type { View } from "@domain/view";

const base: View = viewOf({
  market: null,
  region: null,
  product: null,
  period: "2026-05",
  months: 12,
  from: null,
  mode: "analyst",
  metric: "attainment",
  compare: null,
  compare2: null,
  search: "",
  show: null,
  sort: null,
  evidence: false,
});
const germanyMarch: View = {
  ...base,
  place: { type: "market", id: "de" },
  period: "2026-03",
};

describe("recordModel", () => {
  test("Germany, March 2026", () => {
    expect(recordModel(germanyMarch)).toEqual({
      scopeName: "Germany",
      period: "2026-03",
      actual: 1211930,
      forecast: 1314025,
      gap: -102095,
      priorYear: 1757641,
      units: 5524,
      growth: expect.closeTo((1211930 / 1757641 - 1) * 100, 6),
      attainment: expect.closeTo((1211930 / 1314025) * 100, 6),
      status: null,
      previous: {
        period: "2026-02",
        change: -452949,
        changePct: expect.closeTo((1211930 / (1211930 + 452949) - 1) * 100, 6),
      },
      rows: 5,
    });
  });

  test("only a latest market record covering all products carries a status", () => {
    const germany = { ...base, place: germanyMarch.place };
    expect(recordModel(germany).status).toBe("off_track");
    expect(recordModel({ ...germany, product: "veltrix" }).status).toBeNull();
    expect(recordModel(base).status).toBeNull();
  });

  test("the first month has no previous month, not a zero change", () => {
    expect(
      recordModel({ ...germanyMarch, period: PERIODS[0] }).previous,
    ).toBeNull();
  });

  test("provenance counts markets in place × products in scope", () => {
    expect(recordModel(base).rows).toBe(13 * 5);
    expect(
      recordModel({
        ...base,
        place: { type: "region", id: "eu" },
        product: "veltrix",
      }).rows,
    ).toBe(5);
  });
});

describe("bridgeModel", () => {
  test("Germany, February → March 2026 reconciles and Veltrix moves most", () => {
    const model = bridgeModel({ ...germanyMarch, product: "nuvora" });
    if (model.type !== "bridge") throw new Error("expected a bridge");
    expect(model.start).toMatchObject({
      period: "2026-02",
      value: 1211930 + 452949,
    });
    expect(model.end).toMatchObject({ period: "2026-03", value: 1211930 });
    expect(model.steps).toHaveLength(5);
    expect(
      model.start.value + model.steps.reduce((sum, s) => sum + s.delta, 0),
    ).toBe(model.end.value);
    model.steps.forEach((s, i) =>
      expect(s.from).toBe(i === 0 ? model.start.value : model.steps[i - 1]?.to),
    );
    expect(model.product).toBe("nuvora");
    expect(model.caption).toMatch(/Veltrix moved most\./);
    expect(model.floor).toBeLessThan(
      Math.min(...model.steps.map((s) => Math.min(s.from, s.to))),
    );
    expect(model.ceil).toBeGreaterThan(model.start.value);
  });

  test("the first month has nothing to bridge from", () => {
    expect(bridgeModel({ ...germanyMarch, period: PERIODS[0] })).toEqual({
      type: "first",
      period: PERIODS[0],
    });
  });

  test("caption names a full decline and the largest move by size", () => {
    const steps = [
      { name: "A", delta: -5 },
      { name: "B", delta: -9 },
    ];
    expect(bridgeCaption(steps, 1_000_000)).toBe(
      "All 2 products declined. B moved most. Axis starts at $1,000,000.",
    );
    expect(
      bridgeCaption(
        [
          { name: "A", delta: -5 },
          { name: "B", delta: 7 },
        ],
        0,
      ),
    ).toBe("B moved most. Axis starts at $0.");
  });

  test("axis floor sits on a round unit below the lowest bar", () => {
    expect(bridgeAxis([1_664_879, 1_211_930])).toEqual({
      floor: 900_000,
      ceil: 1_664_879 * 1.02,
    });
  });
});

describe("heatmapModel", () => {
  test("one cell per market and month in the window, grouped by region", () => {
    const model = heatmapModel(base);
    expect(model.periods).toHaveLength(12);
    const rows = model.groups.flatMap((g) => g.rows);
    expect(rows.map((r) => r.id).sort()).toEqual([...MARKET_IDS].sort());
    expect(rows.reduce((n, r) => n + r.cells.length, 0)).toBe(13 * 12);
    expect(model.groups.map((g) => g.id)).toEqual([
      "na",
      "eu",
      "apac",
      "latam",
    ]);
  });

  test("Germany March gap in points", () => {
    const de = heatmapModel(germanyMarch)
      .groups.flatMap((g) => g.rows)
      .find((r) => r.id === "de");
    const march = de?.cells.find((c) => c.period === "2026-03");
    expect(march?.gap).toBeCloseTo((1211930 / 1314025) * 100 - 100, 6);
    expect(march?.step).toBe(0);
  });

  test("a region and a market within it show the same regional peers", () => {
    const region = heatmapModel({
      ...base,
      place: { type: "region", id: "apac" },
    });
    const market = heatmapModel({
      ...base,
      place: { type: "market", id: "jp" },
    });
    expect(region.groups.map((group) => group.id)).toEqual(["apac"]);
    expect(region.groups[0]?.rows.map((row) => row.id)).toEqual([
      "jp",
      "cn",
      "in",
      "au",
    ]);
    expect(region.selected).toBeNull();
    expect(market.groups).toEqual(region.groups);
    expect(market.selected).toBe("jp");
  });

  test("seven diverging steps", () => {
    expect([-8, -3, -1, 0, 1, 3, 8].map(heatStep)).toEqual([
      0, 1, 2, 3, 4, 5, 6,
    ]);
  });
});

describe("radarModel", () => {
  test("ranks every market within 1..13 on every axis", () => {
    const model = radarModel(base);
    expect(model.markets).toHaveLength(13);
    for (const m of model.markets) {
      for (const axis of model.axes) {
        expect(m.scores[axis].rank).toBeGreaterThanOrEqual(1);
        expect(m.scores[axis].rank).toBeLessThanOrEqual(13);
        expect(m.scores[axis].reach).toBeGreaterThanOrEqual(0.25);
        expect(m.scores[axis].reach).toBeLessThanOrEqual(1);
      }
    }
    for (const axis of model.axes)
      expect(
        model.markets.filter((m) => m.scores[axis].rank === 1).length,
      ).toBeGreaterThan(0);
  });

  test("portfolio share uses the market's fraction of portfolio revenue", () => {
    const model = radarModel(base);
    expect(model.primary.id).toBe("de");
    expect(model.primary.scores.portfolioShare.value).toBeCloseTo(
      (1676586 / 22850419) * 100,
      6,
    );
    const total = model.markets.reduce(
      (sum, m) => sum + m.scores.portfolioShare.value,
      0,
    );
    expect(total).toBeCloseTo(100, 6);
  });

  test("ties share a rank", () => {
    expect(ranksOf([5, 9, 9, 1])).toEqual([3, 1, 1, 4]);
  });

  test("regional defaults follow catalog order and allow cross-region comparisons", () => {
    const place = { type: "region", id: "latam" } as const;
    expect(radarPair(place, null)).toEqual({
      primary: "br",
      comparison: "mx",
    });
    expect(radarPair(place, "br").comparison).toBe("mx");
    const model = radarModel({ ...base, place, compare: "jp", compare2: "us" });
    expect([model.primary.id, model.comparison.id, model.third?.id]).toEqual([
      "br",
      "jp",
      "us",
    ]);
    expect(model.markets).toEqual(radarModel(base).markets);
    expect(model.third).toEqual(model.markets.find((m) => m.id === "us"));
  });

  test("the third market must differ from both resolved markets", () => {
    expect(radarModel(base).third).toBeNull();
    expect(radarModel({ ...base, compare2: "de" }).third).toBeNull();
    expect(radarModel({ ...base, compare2: "cn" }).third).toBeNull();
    expect(
      radarModel({
        ...base,
        place: { type: "market", id: "cn" },
        compare: "cn",
        compare2: "us",
      }).third,
    ).toBeNull();
  });

  test("default pair is Germany against China, never a market against itself", () => {
    expect(radarPair({ type: "portfolio" }, null)).toEqual({
      primary: "de",
      comparison: "cn",
    });
    expect(radarPair({ type: "market", id: "jp" }, "us")).toEqual({
      primary: "jp",
      comparison: "us",
    });
    expect(radarPair({ type: "market", id: "cn" }, "cn")).toEqual({
      primary: "cn",
      comparison: "us",
    });
    const model = radarModel({
      ...base,
      place: { type: "market", id: "fr" },
      compare: "gb",
    });
    expect([model.primary.id, model.comparison.id]).toEqual(["fr", "gb"]);
  });
});

describe("mapModel", () => {
  test("the latest all-product map uses the snapshot status", () => {
    const model = mapModel(base);
    expect(model.snapshot).toBe(true);
    expect(model.list.find((m) => m.id === "es")?.status).toEqual({
      type: "snapshot",
      status: "off_track",
    });
  });

  test("the March map compares Spain with its March forecast", () => {
    const model = mapModel(germanyMarch);
    const spain = model.list.find((m) => m.id === "es");
    expect(model.snapshot).toBe(false);
    expect(spain?.value).toBeCloseTo(104.8, 1);
    expect(spain?.status).toEqual({ type: "plan", met: true });
  });

  test("a product's plan depends on attainment even when showing growth", () => {
    const model = mapModel({ ...base, product: "veltrix", metric: "growth" });
    const spain = model.list.find((m) => m.id === "es");
    expect(model.snapshot).toBe(false);
    expect(spain?.value).toBeLessThan(0);
    expect(spain?.status).toEqual({ type: "plan", met: true });
    expect(model.list.find((m) => m.id === "de")?.status).toEqual({
      type: "plan",
      met: false,
    });
  });

  test("a market frames its region and keeps its neighbours on the scale", () => {
    const model = mapModel(germanyMarch);
    expect(model.frame).toBe("eu");
    expect(model.frameName).toBe("Europe");
    expect(model.selected).toBe("de");
    expect(model.list.map((m) => m.id).sort()).toEqual([
      "de",
      "es",
      "fr",
      "gb",
      "it",
    ]);
    expect(model.list.map((m) => m.value)).toEqual(
      [...model.list.map((m) => m.value)].sort((a, b) => a - b),
    );
    expect(model.markets).toHaveLength(13);
  });

  test("the portfolio frames the world with every market in scope", () => {
    const model = mapModel({ ...base, metric: "growth" });
    expect(model.frame).toBe("world");
    expect(model.list).toHaveLength(13);
  });
});
