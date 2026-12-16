import { expect, test } from "vitest";
import {
  compact,
  count,
  dollars,
  formatPeriod,
  formatPeriodLong,
  formatPeriodTick,
  percent,
  points,
  toneOf,
} from "@domain/format";

test("reporting months have short and long labels", () => {
  expect(formatPeriod("2026-03")).toBe("Mar 2026");
  expect(formatPeriodLong("2026-03")).toBe("March 2026");
});

test("chart ticks show the year in January and when requested", () => {
  expect(formatPeriodTick("2025-06", true)).toBe("Jun ’25");
  expect(formatPeriodTick("2026-01")).toBe("Jan ’26");
  expect(formatPeriodTick("2026-03")).toBe("Mar");
});

test("dollars use a true minus and an optional plus", () => {
  expect(dollars(22_850_419)).toBe("$22,850,419");
  expect(dollars(-102_095)).toBe("−$102,095");
  expect(dollars(101_971, true)).toBe("+$101,971");
});

test("compact dollars distinguish millions from thousands", () => {
  expect(compact(22_850_419)).toBe("$22.85M");
  expect(compact(-452_949, true)).toBe("−$453K");
  expect(compact(9_420)).toBe("$9.4K");
});

test("percentages and point changes round to one decimal without signed zero", () => {
  expect(percent(-0.003, true)).toBe("0.0%");
  expect(percent(-27.24, true)).toBe("−27.2%");
  expect(points(1.25)).toBe("+1.3 pt");
});

test("unit counts use thousands separators", () => {
  expect(count(103_868)).toBe("103,868");
});

test("tone follows the sign of the change", () => {
  expect(toneOf(-1)).toBe("negative");
  expect(toneOf(0)).toBe("neutral");
  expect(toneOf(1)).toBe("positive");
});
