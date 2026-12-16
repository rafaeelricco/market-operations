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
import type { View } from "@domain/view";
import { germanyMarch, mayPortfolio } from "@/tests/views";

const portfolio: View = { ...mayPortfolio, mode: "analyst" };
const germany: View = { ...germanyMarch, mode: "analyst" };

describe("recordModel", () => {
  test("Germany in March 2026 compares against plan, last year and February", () => {
    expect(recordModel(germany)).toEqual({
      scopeName: "Germany",
      period: "2026-03",
      actual: 1_211_930,
      forecast: 1_314_025,
      gap: -102_095,
      priorYear: 1_757_641,
      units: 5524,
      growth: expect.closeTo((1_211_930 / 1_757_641 - 1) * 100, 6),
      attainment: expect.closeTo((1_211_930 / 1_314_025) * 100, 6),
      status: null,
      previous: {
        period: "2026-02",
        change: -452_949,
        changePct: expect.closeTo((1_211_930 / 1_664_879 - 1) * 100, 6),
      },
      rows: 5,
    });
  });

  test("only a latest market record covering all products carries a status", () => {
    const germanyMay = { ...portfolio, place: germany.place };
    expect(recordModel(germanyMay).status).toBe("off_track");
    const veltrix = recordModel({ ...germanyMay, product: "veltrix" });
    expect(veltrix.status).toBeNull();
    expect(recordModel(portfolio).status).toBeNull();
  });

  test("the first month has no previous record", () => {
    const first = recordModel({ ...germany, period: PERIODS[0] });
    expect(first.previous).toBeNull();
  });

  test("provenance counts markets in place × products in scope", () => {
    expect(recordModel(portfolio).rows).toBe(13 * 5);
    expect(
      recordModel({
        ...portfolio,
        place: { type: "region", id: "eu" },
        product: "veltrix",
      }).rows,
    ).toBe(5);
  });
});

describe("bridgeModel", () => {
  test("Germany, February → March 2026 reconciles and Veltrix moves most", () => {
    const model = bridgeModel({ ...germany, product: "nuvora" });
    if (model.type !== "bridge") throw new Error("expected a bridge");
    expect(model.start).toMatchObject({
      period: "2026-02",
      value: 1_664_879,
    });
    expect(model.end).toMatchObject({ period: "2026-03", value: 1_211_930 });
    expect(model.steps).toHaveLength(5);
    let revenue = model.start.value;
    for (const step of model.steps) {
      expect(step.from).toBe(revenue);
      revenue += step.delta;
      expect(step.to).toBe(revenue);
      expect(model.floor).toBeLessThan(Math.min(step.from, step.to));
    }
    expect(revenue).toBe(model.end.value);
    expect(model.product).toBe("nuvora");
    expect(model.caption).toMatch(/Veltrix moved most\./);
    expect(model.ceil).toBeGreaterThan(model.start.value);
  });

  test("the first month has nothing to bridge from", () => {
    expect(bridgeModel({ ...germany, period: PERIODS[0] })).toEqual({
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
    const model = heatmapModel(portfolio);
    expect(model.periods).toHaveLength(12);
    const rows = model.groups.flatMap((g) => g.rows);
    expect(rows.map((r) => r.id).sort()).toEqual([...MARKET_IDS].sort());
    for (const row of rows) {
      expect(row.cells.map((cell) => cell.period), row.id).toEqual(model.periods);
    }
    expect(model.groups.map((g) => g.id)).toEqual([
      "na",
      "eu",
      "apac",
      "latam",
    ]);
  });

  test("Germany March gap in points", () => {
    const rows = heatmapModel(germany).groups.flatMap((group) => group.rows);
    const row = rows.find((market) => market.id === "de");
    const march = row?.cells.find((cell) => cell.period === "2026-03");
    expect(march?.gap).toBeCloseTo((1_211_930 / 1_314_025) * 100 - 100, 6);
    expect(march?.step).toBe(0);
  });

  test("a region and a market within it show the same regional peers", () => {
    const region = heatmapModel({
      ...portfolio,
      place: { type: "region", id: "apac" },
    });
    const market = heatmapModel({
      ...portfolio,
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
    const model = radarModel(portfolio);
    expect(model.markets).toHaveLength(13);
    for (const axis of model.axes) {
      const scores = model.markets.map((market) => market.scores[axis]);
      expect(scores.map((score) => score.rank)).toContain(1);
      for (const { rank, reach } of scores) {
        expect(rank).toBeGreaterThanOrEqual(1);
        expect(rank).toBeLessThanOrEqual(13);
        expect(reach).toBeGreaterThanOrEqual(0.25);
        expect(reach).toBeLessThanOrEqual(1);
      }
    }
  });

  test("portfolio share uses the market's fraction of portfolio revenue", () => {
    const model = radarModel(portfolio);
    expect(model.primary.id).toBe("de");
    expect(model.primary.scores.portfolioShare.value).toBeCloseTo(
      (1_676_586 / 22_850_419) * 100,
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
    const model = radarModel({
      ...portfolio,
      place,
      compare: "jp",
      compare2: "us",
    });
    expect([model.primary.id, model.comparison.id, model.third?.id]).toEqual([
      "br",
      "jp",
      "us",
    ]);
    expect(model.markets).toEqual(radarModel(portfolio).markets);
    expect(model.third).toEqual(model.markets.find((m) => m.id === "us"));
  });

  test("the third market must differ from both resolved markets", () => {
    expect(radarModel(portfolio).third).toBeNull();
    expect(radarModel({ ...portfolio, compare2: "de" }).third).toBeNull();
    expect(radarModel({ ...portfolio, compare2: "cn" }).third).toBeNull();
    expect(
      radarModel({
        ...portfolio,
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
      ...portfolio,
      place: { type: "market", id: "fr" },
      compare: "gb",
    });
    expect([model.primary.id, model.comparison.id]).toEqual(["fr", "gb"]);
  });
});

describe("mapModel", () => {
  test("the latest all-product map uses the snapshot status", () => {
    const model = mapModel(portfolio);
    expect(model.snapshot).toBe(true);
    expect(model.list.find((m) => m.id === "es")?.status).toEqual({
      type: "snapshot",
      status: "off_track",
    });
  });

  test("the March map compares Spain with its March forecast", () => {
    const model = mapModel(germany);
    const spain = model.list.find((m) => m.id === "es");
    expect(model.snapshot).toBe(false);
    expect(spain?.value).toBeCloseTo(104.8, 1);
    expect(spain?.status).toEqual({ type: "plan", met: true });
  });

  test("a product's plan depends on attainment even when showing growth", () => {
    const model = mapModel({
      ...portfolio,
      product: "veltrix",
      metric: "growth",
    });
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
    const model = mapModel(germany);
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
    const values = model.list.map((market) => market.value);
    expect(values).toEqual(values.toSorted((a, b) => a - b));
    expect(model.markets).toHaveLength(13);
  });

  test("the portfolio frames the world with every market in scope", () => {
    const model = mapModel({ ...portfolio, metric: "growth" });
    expect(model.frame).toBe("world");
    expect(model.list).toHaveLength(13);
  });
});
