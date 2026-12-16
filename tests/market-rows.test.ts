import { describe, expect, test } from "vitest";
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
const rows = [
  row("de", "Germany", -50),
  row("fr", "France", -10),
  row("es", "Spain", 20),
];

describe("visibleRows", () => {
  test("the watchlist keeps flagged markets, worst gap first by default", () => {
    expect(
      visibleRows(rows, {
        show: "Watchlist",
        query: "",
        sort: DEFAULT_SORT,
      }).map((r) => r.id),
    ).toEqual(["de", "fr"]);
  });

  test("search matches the name or ISO code, ignoring case and spaces", () => {
    expect(
      visibleRows(rows, {
        show: "All",
        query: " spa ",
        sort: DEFAULT_SORT,
      }).map((r) => r.id),
    ).toEqual(["es"]);
    expect(
      visibleRows(rows, { show: "All", query: "fr", sort: DEFAULT_SORT }).map(
        (r) => r.id,
      ),
    ).toEqual(["fr"]);
    expect(
      visibleRows(rows, {
        show: "Watchlist",
        query: "spain",
        sort: DEFAULT_SORT,
      }),
    ).toEqual([]);
  });

  test("sorts by name or figure in either direction without touching the input", () => {
    const copy = [...rows];
    expect(
      visibleRows(rows, {
        show: "All",
        query: "",
        sort: { key: "name", direction: "ascending" },
      }).map((r) => r.id),
    ).toEqual(["fr", "de", "es"]);
    expect(
      visibleRows(rows, {
        show: "All",
        query: "",
        sort: { key: "gap", direction: "descending" },
      }).map((r) => r.id),
    ).toEqual(["es", "fr", "de"]);
    expect(rows).toEqual(copy);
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
    const snapshots = rows.map((row, index): MarketRow => ({
      ...row,
      status: { type: "snapshot", status: "on_track" },
      marketShare: index * 2,
    }));
    const sort = effectiveMarketSort(requested, marketColumns(true, true));
    expect(sort).toEqual(requested);
    expect(
      visibleRows(snapshots, { show: "All", query: "", sort }).map(
        (row) => row.id,
      ),
    ).toEqual(["es", "fr", "de"]);
    for (const columns of [
      marketColumns(true, false),
      marketColumns(false, true),
    ]) {
      const fallback = effectiveMarketSort(requested, columns);
      expect(fallback).toEqual(DEFAULT_SORT);
      expect(
        visibleRows(rows, { show: "All", query: "a", sort: fallback }).map(
          (row) => row.id,
        ),
      ).toEqual(["de", "fr", "es"]);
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
