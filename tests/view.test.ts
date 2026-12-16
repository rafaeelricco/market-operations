import { createSerializer } from "nuqs";
import { createLoader } from "nuqs/server";
import { expect, test } from "vitest";
import { PERIODS } from "@domain/ids";
import { MONTHS, changeView, windowPeriods, type View } from "@domain/view";
import {
  isNavigation,
  linkToView,
  queryOf,
  tableOnly,
  viewOf,
  viewParsers,
} from "@desk/query";

const load = createLoader(viewParsers);
const serialize = createSerializer(viewParsers);
const viewAt = (search: string): View => viewOf(load(search));
const initial = viewAt("");

test("an empty or unknown query is the May 2026 portfolio", () => {
  expect(initial).toMatchObject({
    place: { type: "portfolio" },
    product: null,
    period: "2026-05",
    months: 12,
    mode: "executive",
  });
  expect(viewAt("?market=xx&period=2030-01&months=7").place).toEqual({
    type: "portfolio",
  });
  expect(viewAt("?market=de&region=apac").place).toEqual({
    type: "market",
    id: "de",
  });
});

test("every period stays inside every window", () => {
  for (const period of PERIODS)
    for (const months of MONTHS) {
      const shown = windowPeriods(changeView(initial, { period, months }));
      expect(shown).toHaveLength(months);
      expect(shown).toContain(period);
    }
});

test("selecting a visible month keeps the window still, through a reload", () => {
  for (const months of MONTHS) {
    const view = changeView(initial, { months });
    const ticks = windowPeriods(view);
    for (const period of ticks) {
      const selected = changeView(view, { period });
      const reloaded = viewAt(serialize(queryOf(selected)));
      expect(reloaded).toEqual(selected);
      expect(windowPeriods(reloaded)).toEqual(ticks);
    }
  }
  const pinned = changeView(initial, { period: "2025-06" });
  expect(pinned.from).toBe("2025-06");
  expect(changeView(pinned, { period: "2024-06" }).from).toBeNull();
  expect(changeView(pinned, { months: 6 }).from).toBeNull();
  expect(viewAt("?period=2025-02&from=2026-04").from).toBeNull();
});

test("scope and mode changes push history; month changes replace it", () => {
  expect(
    isNavigation(
      initial,
      changeView(initial, { place: { type: "market", id: "de" } }),
    ),
  ).toBe(true);
  expect(isNavigation(initial, changeView(initial, { mode: "analyst" }))).toBe(
    true,
  );
  expect(
    isNavigation(initial, changeView(initial, { period: "2026-03" })),
  ).toBe(false);
});

test("only a complete month count selects a non-default window", () => {
  expect(viewAt("?months=6garbage").months).toBe(12);
  expect(viewAt("?months=24.5").months).toBe(12);
  expect(viewAt("?months=6").months).toBe(6);
});

test("market preferences and an extra comparison survive serialization without losing spaces", () => {
  const view = viewAt(
    "?mode=analyst&market=de&compare=cn&compare2=jp&show=watchlist&search=United%20K%20&sort=gap.asc",
  );
  expect(view).toMatchObject({
    show: "Watchlist",
    search: "United K ",
    compare: "cn",
    compare2: "jp",
    sort: { key: "gap", direction: "ascending" },
  });
  expect(viewAt(serialize(queryOf(view)))).toEqual(view);
  expect(viewAt("?show=all&sort=marketShare.desc")).toMatchObject({
    show: "All",
    sort: { key: "marketShare", direction: "descending" },
  });
});

test.each([
  "gap.asc.",
  "growth.asc.extra",
  "name.bad",
  "region.asc",
  "constructor.desc",
])(
  "invalid sort %s and unknown filters revert to the mode defaults",
  (sort) => {
    expect(viewAt(`?show=invalid&sort=${sort}&compare2=xx`)).toMatchObject({
      show: null,
      sort: null,
      compare2: null,
      search: "",
    });
  },
);

test("a newly copied URL uses pending edits, clears stale scope and preserves unrelated state", () => {
  const base =
    "https://example.test/?market=de&search=France&sort=gap.desc&fail=1#desk";
  const pending = changeView(initial, {
    search: "A & B+%",
    show: "All",
    compare2: "ca",
  });
  const copy = new URL(linkToView(base, pending));
  expect(copy.hash).toBe("#desk");
  expect(Object.fromEntries(copy.searchParams)).toEqual({
    search: "A & B+%",
    show: "all",
    compare2: "ca",
    fail: "1",
  });
  expect(viewAt(copy.search)).toEqual(pending);
});

test("table preferences alone use shallow routing, comparisons and financial filters fetch the board", () => {
  expect(tableOnly({ search: "G", show: "All", sort: null })).toBe(true);
  expect(tableOnly({ search: "G", period: "2025-04" })).toBe(false);
  expect(tableOnly({ compare2: "fr" })).toBe(false);
  expect(
    isNavigation(
      initial,
      changeView(initial, { search: "Germany", compare2: "mx" }),
    ),
  ).toBe(false);
  expect(isNavigation(initial, changeView(initial, { evidence: true }))).toBe(
    true,
  );
});
