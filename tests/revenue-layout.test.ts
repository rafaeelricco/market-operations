import { describe, expect, test } from "vitest"
import { compact } from "@domain/format"
import type { RevenuePoint } from "@server/overview"
import { columnForKey, columnLabel, revenueLayout } from "@desk/revenue/revenue-layout"

const point = (period: RevenuePoint["period"], actual: number, forecast: number, priorYear: number): RevenuePoint => ({
  period,
  actual,
  forecast,
  priorYear,
  gap: actual - forecast,
  growth: (actual / priorYear - 1) * 100,
})
const march = point("2026-03", 800, 1000, 900)
const april = point("2026-04", 1200, 1000, 1000)
const points = [march, april, point("2026-05", 1000, 1000, 1100)]

describe("revenueLayout", () => {
  const width = 372
  const layout = revenueLayout({ points, selected: { index: 1, point: april } }, width)

  test("the selected month is labelled with its year", () => {
    expect(layout.columns.filter((column) => column.selected)).toMatchObject([{ point: april, tick: "Apr ’26", cx: layout.chip.x }])
  })

  test("a 260px plot keeps six-month labels at least 52px apart and retains the selected month", () => {
    const months = [point("2025-12", 800, 900, 900), point("2026-01", 900, 900, 900), point("2026-02", 750, 900, 900), ...points]
    for (const [index, point] of months.entries()) {
      const { columns, plotWidth } = revenueLayout({ points: months, selected: { index, point } }, 332)
      expect(plotWidth).toBe(260)
      const labels = columns.filter((column) => column.tick !== null)
      expect(labels.some((column) => column.point === point)).toBe(true)
      expect(labels.length).toBeGreaterThan(1)
      for (const [i, label] of labels.entries()) {
        const previous = labels[i - 1]
        if (previous) expect(label.cx - previous.cx).toBeGreaterThanOrEqual(52)
      }
    }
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
