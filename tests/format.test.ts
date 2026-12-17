import { expect, test } from "vitest"
import { compact, count, dollars, formatPeriod, formatPeriodLong, formatPeriodTick, percent, points, toneOf } from "@domain/format"

test("reporting months have short and long labels", () => {
  expect(formatPeriod("2026-03")).toBe("Mar 2026")
  expect(formatPeriodLong("2026-03")).toBe("March 2026")
})

test("chart ticks show the year in January and when requested", () => {
  expect(formatPeriodTick("2025-06", true)).toBe("Jun ’25")
  expect(formatPeriodTick("2026-01")).toBe("Jan ’26")
  expect(formatPeriodTick("2026-03")).toBe("Mar")
})

test("dollars use a true minus and an optional plus", () => {
  expect(dollars(22_850_419)).toBe("$22,850,419")
  expect(dollars(-102_095)).toBe("−$102,095")
  expect(dollars(101_971, true)).toBe("+$101,971")
})

test("compact dollars distinguish millions from thousands", () => {
  expect(compact(22_850_419)).toBe("$22.85M")
  expect(compact(-452_949, true)).toBe("−$453K")
  expect(compact(9_420)).toBe("$9.4K")
})

test("signed changes keep their direction even when they would round to zero", () => {
  expect(percent(-0, true)).toBe("0.0%")
  expect(percent(-0.003, true)).toBe("<0%")
  expect(percent(0.003, true)).toBe(">0%")
  expect(percent(-0.01608, true)).toBe("−0.02%")
  expect(percent(-27.24, true)).toBe("−27.2%")
  expect(points(1.25)).toBe("+1.3 pt")
})

test.each([
  [99.9629, "99.96%", "−0.04 pt"],
  [100.034, "100.03%", "+0.03 pt"],
  [99.999, "<100%", "<0 pt"],
  [100.001, ">100%", ">0 pt"],
  [100, "100.0%", "0.0 pt"],
] as const)("attainment %s and its gap agree on which side of plan the market falls", (attainment, label, gap) => {
  expect(percent(attainment)).toBe(label)
  expect(points(attainment - 100)).toBe(gap)
})

test("unit counts use thousands separators", () => {
  expect(count(103_868)).toBe("103,868")
})

test("tone follows the sign of the change", () => {
  expect(toneOf(-1)).toBe("negative")
  expect(toneOf(0)).toBe("neutral")
  expect(toneOf(1)).toBe("positive")
})

test.each([
  [-5, "−5.0 pt"],
  [-4.99, "−4.99 pt"],
  [-1.99696, ">−2 pt"],
  [-0.48, "−0.48 pt"],
  [0.5, "+0.5 pt"],
  [0.50001, ">+0.5 pt"],
  [2.014, "+2.01 pt"],
  [5.03, "+5.03 pt"],
] as const)("gap %s retains its heatmap band", (value, label) => {
  expect(points(value)).toBe(label)
})
