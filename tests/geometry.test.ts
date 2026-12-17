import { expect, test } from "vitest"
import { heatStep } from "@domain/scales"

test("forecast gaps on heatmap boundaries stay in the lower step", () => {
  expect([-5, -2, -0.5, 0.5, 2, 5, 8].map(heatStep)).toEqual([0, 1, 2, 3, 4, 5, 6])
})
