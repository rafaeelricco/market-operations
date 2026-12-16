import { createSerializer } from "nuqs";
import { createLoader } from "nuqs/server";
import { expect, test } from "vitest";
import { PERIODS } from "@domain/ids";
import { MONTHS, changeView, windowPeriods, type View } from "@domain/view";
import { isNavigation, queryOf, viewOf, viewParsers } from "@desk/query";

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
