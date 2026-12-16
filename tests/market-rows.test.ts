import { describe, expect, test } from "vitest";
import type { MarketShow } from "@domain/view";
import type { MarketRow } from "@server/overview";
import {
  DEFAULT_SORT,
  effectiveMarketSort,
  marketColumns,
  nextMarketSort,
  visibleRows,
} from "@desk/market-rows";

const row = (id: MarketRow["id"], name: string, gap: number): MarketRow => ({
  id,
  name,
  iso2: id.toUpperCase(),
  regionId: "eu",
  actual: 1000 + gap,
  forecast: 1000,
  gap,
  priorYear: 900,
  growth: 0,
  attainment: 100 + gap / 10,
  units: 10,
  marketShare: null,
  fill: 0.5,
  spark: [],
  status: { type: "plan", met: gap >= 0 },
});
const france = row("fr", "France", -10);
const spain = row("es", "Spain", 20);
const germany = row("de", "Germany", -50);
const rows = [france, spain, germany];

const ids = (markets: MarketRow[]) => markets.map((market) => market.id);

describe("visibleRows", () => {
  const matches = (query: string, show: MarketShow = "All") =>
    ids(visibleRows(rows, { show, query, sort: DEFAULT_SORT }));

  test("the watchlist keeps flagged markets, worst gap first", () => {
    expect(matches("", "Watchlist")).toEqual(["de", "fr"]);
    expect(matches("spain", "Watchlist")).toEqual([]);
  });

  test("search ignores case and surrounding spaces in market names", () => {
    expect(matches(" spa ")).toEqual(["es"]);
  });

  test("an ISO code matches even when absent from the market name", () => {
    expect(matches("DE")).toEqual(["de"]);
  });

  test("sorting by name or gap leaves the input order intact", () => {
    const all = { show: "All", query: "" } as const;
    const byName = { key: "name", direction: "ascending" } as const;
    const byGap = { key: "gap", direction: "descending" } as const;
    expect(ids(visibleRows(rows, { ...all, sort: byName }))).toEqual([
      "fr",
      "de",
      "es",
    ]);
    expect(ids(visibleRows(rows, { ...all, sort: byGap }))).toEqual([
      "es",
      "fr",
      "de",
    ]);
    expect(rows).toEqual([france, spain, germany]);
  });
});

describe("nextMarketSort", () => {
  test("the same header flips; a new one starts A–Z for names, largest first for figures", () => {
    expect(nextMarketSort(DEFAULT_SORT, "gap")).toEqual({
      key: "gap",
      direction: "descending",
    });
    expect(nextMarketSort(DEFAULT_SORT, "name")).toEqual({
      key: "name",
      direction: "ascending",
    });
    expect(nextMarketSort(DEFAULT_SORT, "actual")).toEqual({
      key: "actual",
      direction: "descending",
    });
  });
});

describe("effectiveMarketSort", () => {
  test("share sorting follows the column and preserves a measured zero", () => {
    const requested = nextMarketSort(DEFAULT_SORT, "marketShare");
    const status = { type: "snapshot", status: "on_track" } as const;
    const snapshots = [
      { ...france, status, marketShare: 2 },
      { ...spain, status, marketShare: 4 },
      { ...germany, status, marketShare: 0 },
    ];
    const sort = effectiveMarketSort(requested, marketColumns(true, true));
    expect(sort).toEqual(requested);
    const sorted = visibleRows(snapshots, { show: "All", query: "", sort });
    expect(ids(sorted)).toEqual(["es", "fr", "de"]);
  });

  test("a hidden market share column falls back to gap sorting", () => {
    const requested = nextMarketSort(DEFAULT_SORT, "marketShare");
    for (const columns of [
      marketColumns(true, false),
      marketColumns(false, true),
    ]) {
      const sort = effectiveMarketSort(requested, columns);
      expect(sort).toEqual(DEFAULT_SORT);
      const sorted = visibleRows(rows, { show: "All", query: "a", sort });
      expect(ids(sorted)).toEqual(["de", "fr", "es"]);
    }
  });

  test("only visible analyst columns can stay sorted in the executive view", () => {
    const columns = marketColumns(false, true);
    const forecast = nextMarketSort(DEFAULT_SORT, "forecast");
    const revenue = nextMarketSort(DEFAULT_SORT, "actual");
    expect(effectiveMarketSort(forecast, columns)).toEqual(DEFAULT_SORT);
    expect(effectiveMarketSort(revenue, columns)).toEqual(revenue);
  });
});
