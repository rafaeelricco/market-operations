import { describe, expect, test } from "vitest";
import { heatStep, mapBin } from "@domain/scales";
import { niceStep, sparkPath, tickIndices } from "@ui/geometry";

describe("sparkPath", () => {
  test("scales values into the padded viewBox", () => {
    const spark = sparkPath([0, 10], 100, 20);
    expect(spark.points).toEqual([
      { x: 2, y: 17 },
      { x: 98, y: 3 },
    ]);
    expect(spark.line).toBe("M2.0,17.0L98.0,3.0");
    expect(spark.area).toBe("M2.0,17.0L98.0,3.0L98.0,20L2.0,20Z");
    expect(spark.baselineY).toBeNull();
  });

  test("a baseline widens the scale and gets its own y", () => {
    const spark = sparkPath([10, 10], 100, 20, 0);
    expect(spark.points.map((p) => p.y)).toEqual([3, 3]);
    expect(spark.baselineY).toBe(17);
  });

  test("a flat series and a single value stay finite", () => {
    const flat = sparkPath([5, 5, 5], 60, 20);
    expect(flat.points.map((point) => point.y)).toEqual([17, 17, 17]);
    expect(sparkPath([5], 60, 20).line).toBe("M2.0,17.0");
  });

  test("no values draw nothing", () => {
    expect(sparkPath([], 60, 20)).toEqual({
      line: "",
      area: "",
      points: [],
      baselineY: null,
    });
  });
});

test("growth on a map boundary stays in the lower bin", () => {
  const growthBin = (n: number) => mapBin(n, "growth");
  expect([-9, -5, -3, -1, 0, 1, 3, 5, 9].map(growthBin)).toEqual([
    0, 0, 1, 1, 2, 2, 3, 3, 4,
  ]);
});

test("forecast gaps on heatmap boundaries stay in the lower step", () => {
  expect([-5, -2, -0.5, 0.5, 2, 5].map(heatStep)).toEqual([0, 1, 2, 3, 4, 5]);
});

describe("niceStep", () => {
  test("rounds a quarter of the range up to a readable step", () => {
    expect(niceStep(28_000_000, 4)).toBe(7_500_000);
    expect(niceStep(2_200_000, 4)).toBe(600_000);
    expect(niceStep(10, 4)).toBe(2.5);
    expect(niceStep(4, 4)).toBe(1);
  });
  test("a non-positive range takes a step of 1", () => {
    expect(niceStep(0, 4)).toBe(1);
    expect(niceStep(-10, 4)).toBe(1);
  });
});

describe("tickIndices", () => {
  test("labels every column when there is room", () => {
    expect(tickIndices(6, 5, 600)).toEqual(new Set([0, 1, 2, 3, 4, 5]));
  });

  test("the selected column stays labelled and labels are at least 52px apart", () => {
    const width = 600;
    const months = 24;
    const ticks = tickIndices(months, 13, width);
    expect(ticks).toContain(13);
    expect(ticks.size).toBeGreaterThan(1);

    const pixelsPerMonth = width / (months - 1);
    const labels = [...ticks].sort((a, b) => a - b);
    for (const [index, label] of labels.entries()) {
      const next = labels[index + 1];
      if (next !== undefined)
        expect((next - label) * pixelsPerMonth).toBeGreaterThanOrEqual(52);
    }
  });
});
