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

test("months", () => {
  expect(formatPeriod("2026-03")).toBe("Mar 2026");
  expect(formatPeriodLong("2026-03")).toBe("March 2026");
  expect(formatPeriodTick("2025-06", true)).toBe("Jun ’25");
  expect(formatPeriodTick("2026-01")).toBe("Jan ’26");
  expect(formatPeriodTick("2026-03")).toBe("Mar");
});

test("figures use a true minus and never a signed zero", () => {
  expect(dollars(22850419)).toBe("$22,850,419");
  expect(dollars(-102095)).toBe("−$102,095");
  expect(dollars(101971, true)).toBe("+$101,971");
  expect(compact(22850419)).toBe("$22.85M");
  expect(compact(-452949, true)).toBe("−$453K");
  expect(compact(9420)).toBe("$9.4K");
  expect(percent(-0.003, true)).toBe("0.0%");
  expect(percent(-27.24, true)).toBe("−27.2%");
  expect(points(1.25)).toBe("+1.3 pt");
  expect(count(103868)).toBe("103,868");
  expect(toneOf(-1)).toBe("negative");
  expect(toneOf(0)).toBe("neutral");
});
