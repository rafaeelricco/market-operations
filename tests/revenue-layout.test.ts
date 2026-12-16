import { describe, expect, test } from "vitest";
import { compact } from "@domain/format";
import type { RevenuePoint } from "@server/overview";
import {
  columnForKey,
  columnLabel,
  revenueLayout,
  roundedBar,
} from "@desk/revenue-layout";

const point = (
  period: RevenuePoint["period"],
  actual: number,
  forecast: number,
  priorYear: number,
): RevenuePoint => ({
  period,
  actual,
  forecast,
  priorYear,
  gap: actual - forecast,
  growth: (actual / priorYear - 1) * 100,
});
const march = point("2026-03", 800, 1000, 900);
const points = [
  march,
  point("2026-04", 1200, 1000, 1000),
  point("2026-05", 1000, 1000, 1100),
];

describe("revenueLayout", () => {
  const layout = revenueLayout(points, 356, 306, 1);

  test("bands split the plot left of the amount gutter", () => {
    expect(layout.plotWidth).toBe(300);
    expect(layout.band).toBe(100);
    expect(layout.barWidth).toBe(30);
    expect(layout.columns.map((c) => c.cx)).toEqual([50, 150, 250]);
  });

  test("the y scale steps evenly to a readable top over the tallest mark", () => {
    expect(layout.grid.map((g) => g.value)).toEqual([400, 800, 1200, 1600]);
    expect(layout.base).toBe(216);
    expect(layout.grid[3]?.y).toBe(40);
  });

  test("bars rise from zero; ticks and rings sit at their amounts", () => {
    const [, april] = layout.columns;
    expect(april?.bar.startsWith(`M135,216V`)).toBe(true);
    expect(april?.forecastY).toBe(216 - (1000 / 1600) * 176);
    expect(april?.selected).toBe(true);
    expect(layout.columns.filter((c) => c.selected)).toHaveLength(1);
  });

  test("the gap strip scales to the widest gap around its own zero line", () => {
    const [march, april, may] = layout.columns;
    expect(march?.gap).toMatchObject({
      y: layout.gapY,
      height: 19,
      tone: "negative",
    });
    expect(april?.gap).toMatchObject({
      y: layout.gapY - 19,
      height: 19,
      tone: "positive",
    });
    expect(may?.gap).toMatchObject({ height: 1, tone: "neutral" });
  });

  test("the chip points to the selected column above its tallest mark", () => {
    expect(layout.chip).toEqual({ x: 150, y: 216 - (1200 / 1600) * 176 - 38 });
    expect(revenueLayout(points, 356, 306, 0).chip?.x).toBe(50);
  });

  test.each([256, 326])(
    "24-month pointers track both edges at %ipx",
    (width) => {
      const series = Array.from({ length: 24 }, () => march);
      for (const index of [0, 1, 22, 23]) {
        const result = revenueLayout(series, width, 306, index);
        expect(result.chip?.x).toBe(result.columns[index]?.cx);
      }
    },
  );

  test("the selected month is always labelled", () => {
    expect(layout.columns[1]?.tick).toBe("Apr ’26");
  });
});

describe("roundedBar", () => {
  test("a zero bar has no corner radius", () => {
    expect(roundedBar(0, 10, 100, 100)).toBe(
      "M0,100V100Q0,100 0,100H10Q10,100 10,100V100Z",
    );
  });
});

describe("columnLabel", () => {
  test("names every figure the column draws", () => {
    expect(columnLabel(march, compact)).toBe(
      "Mar 2026, actual $800, forecast $1.0K, −$200 versus forecast, prior year $900",
    );
  });
});

describe("columnForKey", () => {
  test("arrows step and stop at the window's edges; Home and End jump", () => {
    expect(columnForKey("ArrowLeft", 0, 12)).toBe(0);
    expect(columnForKey("ArrowRight", 4, 12)).toBe(5);
    expect(columnForKey("ArrowRight", 11, 12)).toBe(11);
    expect(columnForKey("Home", 6, 12)).toBe(0);
    expect(columnForKey("End", 6, 12)).toBe(11);
    expect(columnForKey("Enter", 6, 12)).toBeNull();
  });
});
