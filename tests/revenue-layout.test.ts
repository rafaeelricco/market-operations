import { describe, expect, test } from "vitest"
import { compact } from "@domain/format"
import type { RevenuePoint } from "@server/overview"
import { columnForKey, columnLabel, revenueLayout } from "@desk/revenue-layout"

const point = (period: RevenuePoint["period"], actual: number, forecast: number, priorYear: number): RevenuePoint => ({
  period,
  actual,
  forecast,
  priorYear,
  gap: actual - forecast,
  growth: (actual / priorYear - 1) * 100,
})
const march = point("2026-03", 800, 1000, 900)
const points = [march, point("2026-04", 1200, 1000, 1000), point("2026-05", 1000, 1000, 1100)]

describe("revenueLayout", () => {
  const width = 372
  const height = 306
  const layout = revenueLayout(points, width, height, 1)

  test("the forecast gap distinguishes a miss, a gain and an exact match", () => {
    expect(layout.columns.map((column) => column.gap.tone)).toEqual(["negative", "positive", "neutral"])
  })

  test("the selected month is labelled with its year", () => {
    expect(layout.columns.filter((column) => column.selected)).toMatchObject([{ period: "2026-04", tick: "Apr ’26" }])
  })
})

describe("columnLabel", () => {
  test("names every figure the column draws", () => {
    expect(columnLabel(march, compact)).toBe("Mar 2026, actual $800, forecast $1.0K, −$200 versus forecast, prior year $900")
  })
})

describe("columnForKey", () => {
  test("arrow keys step one month within the reporting window", () => {
    expect(columnForKey("ArrowRight", 0, 12)).toBe(1)
    expect(columnForKey("ArrowLeft", 1, 12)).toBe(0)
    expect(columnForKey("ArrowLeft", 0, 12)).toBe(0)
    expect(columnForKey("ArrowRight", 11, 12)).toBe(11)
  })

  test("Enter leaves navigation to the focused control", () => {
    expect(columnForKey("Enter", 6, 12)).toBeNull()
  })
})
