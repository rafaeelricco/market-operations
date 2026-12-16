import { describe, expect, test } from "vitest";
import {
  labelPosition,
  mapHeight,
  project,
  projectionOf,
  viewportOf,
} from "@desk/map/geometry";
import { frameIdOf } from "@server/analysis";
import { catalog } from "@server/catalog";
import { mapBin } from "@domain/scales";
import { MARKET_IDS, type MarketId, type RegionId } from "@domain/ids";
import { FRAMES, world } from "@desk/map/world";

const regionOf = (id: MarketId): RegionId => catalog.markets[id].regionId;

describe("frames", () => {
  test("a market zooms to its region while the portfolio shows the world", () => {
    expect(frameIdOf({ type: "portfolio" }, regionOf)).toBe("world");
    expect(frameIdOf({ type: "region", id: "apac" }, regionOf)).toBe("apac");
    expect(frameIdOf({ type: "market", id: "de" }, regionOf)).toBe("eu");
  });

  test("maps keep their aspect ratio until they reach the chart height limit", () => {
    expect(mapHeight(340, true)).toBe(200);
    expect(mapHeight(410, false)).toBe(200);
    expect(mapHeight(796, true)).toBe(292);
    expect(mapHeight(796, false)).toBe(292);
  });

  test.each([
    { compact: false, width: 410, height: 200 },
    { compact: true, width: 340, height: 200 },
    { compact: true, width: 796, height: 292 },
  ])(
    "the viewport projects into $width × $height",
    ({ compact, width, height }) => {
      expect(viewportOf(FRAMES.eu, compact, width)).toEqual({
        width,
        height,
        projection: projectionOf(FRAMES.eu, width, height),
      });
    },
  );

  test("the projection fits the frame, centred", () => {
    const projection = projectionOf(
      { x: 100, y: 50, w: 200, h: 100 },
      400,
      400,
    );
    expect(projection.scale).toBe(2);
    expect(project(projection, [100, 50])).toEqual({ x: 0, y: 100 });
    expect(project(projection, [300, 150])).toEqual({ x: 400, y: 300 });
  });

  test.each([
    [256, 125],
    [316, 148],
    [440, 290],
    [1000, 292],
  ])(
    "all market anchors fit both the world and regional frames at %i × %i",
    (width, height) => {
      for (const id of MARKET_IDS) {
        for (const frame of ["world", regionOf(id)] as const) {
          const projection = projectionOf(FRAMES[frame], width, height);
          const { x, y } = project(projection, world.markets[id].anchor);
          const label = `${id} on the ${frame} map`;
          expect(x, label).toBeGreaterThan(0);
          expect(x, label).toBeLessThan(width);
          expect(y, label).toBeGreaterThan(0);
          expect(y, label).toBeLessThan(height);
        }
      }
    },
  );

  test("labels clear the market and stay inside the plot even at the edges", () => {
    expect(labelPosition({ x: 0, y: 0 }, 400, 200)).toMatchObject({
      left: 0,
      top: expect.closeTo(7),
    });
    expect(labelPosition({ x: 200, y: 138 }, 400, 200)).toEqual({
      left: 50,
      top: 50,
    });
    expect(labelPosition({ x: 410, y: 250 }, 400, 200)).toEqual({
      left: 100,
      top: 88,
    });
    expect(labelPosition({ x: -10, y: -30 }, 400, 200)).toEqual({
      left: 0,
      top: 0,
    });
  });
});

describe("bins", () => {
  test("map bins center attainment on 100% and growth on zero", () => {
    expect([90, 97, 100, 103, 110].map((v) => mapBin(v, "attainment"))).toEqual(
      [0, 1, 2, 3, 4],
    );
    expect([-10, -3, 0, 3, 10].map((v) => mapBin(v, "growth"))).toEqual([
      0, 1, 2, 3, 4,
    ]);
  });
});
