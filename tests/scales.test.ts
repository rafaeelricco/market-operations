import { expect, test } from "vitest"
import { heatStep, mapBin } from "@domain/scales"

test("forecast gaps on heatmap boundaries stay in the lower step", () => {
  expect([-5, -2, -0.5, 0.5, 2, 5, 8].map(heatStep)).toEqual([0, 1, 2, 3, 4, 5, 6])
})

test("map bins center attainment on 100% and growth on zero", () => {
  expect([90, 97, 100, 103, 110].map((v) => mapBin(v, "attainment"))).toEqual([0, 1, 2, 3, 4])
  expect([-9, -5, -3, -1, 0, 1, 3, 5, 9].map((v) => mapBin(v, "growth"))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4])
})
