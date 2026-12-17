import { describe, expect, test } from "vitest"
import { heatStep } from "@domain/scales"
import { sparkPath } from "@ui/geometry"

describe("sparkPath", () => {
  test("a flat series and a single value stay finite", () => {
    const flat = sparkPath([5, 5, 5], 60, 20)
    const single = sparkPath([5], 60, 20)
    expect(flat.points).toHaveLength(3)
    expect(single.points).toHaveLength(1)
    expect(new Set(flat.points.map((point) => point.y)).size).toBe(1)
    for (const { x, y } of [...flat.points, ...single.points]) {
      expect(Number.isFinite(x)).toBe(true)
      expect(Number.isFinite(y)).toBe(true)
    }
  })

  test("no values draw nothing", () => {
    expect(sparkPath([], 60, 20)).toEqual({
      line: "",
      area: "",
      points: [],
      baselineY: null,
    })
  })
})

test("forecast gaps on heatmap boundaries stay in the lower step", () => {
  expect([-5, -2, -0.5, 0.5, 2, 5, 8].map(heatStep)).toEqual([0, 1, 2, 3, 4, 5, 6])
})
