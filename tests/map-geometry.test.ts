import { describe, expect, test } from "vitest";
import {
  LAND_RED,
  dotState,
  labelPosition,
  mapHeight,
  marketRed,
  project,
  projectionOf,
  sampleLattice,
  viewportOf,
} from "@desk/map/geometry";
import { frameIdOf } from "@server/analysis";
import { mapBin } from "@domain/scales";
import { MARKET_IDS, type MarketId, type RegionId } from "@domain/ids";
import { FRAMES, world } from "@desk/map/world";

const regionOf = (id: MarketId): RegionId => (id === "de" ? "eu" : "na");

describe("frames", () => {
  test("a place picks its frame; a market zooms to its region", () => {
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
    const p = projectionOf({ x: 100, y: 50, w: 200, h: 100 }, 400, 400);
    expect(p.scale).toBe(2);
    expect(project(p, [100, 50])).toEqual({ x: 0, y: 100 });
    expect(project(p, [300, 150])).toEqual({ x: 400, y: 300 });
  });

  test("every market's anchor lands inside the world frame", () => {
    const width = 1000;
    const height = mapHeight(width, false);
    const p = projectionOf(FRAMES.world, width, height);
    for (const id of MARKET_IDS) {
      const { x, y } = project(p, world.markets[id].anchor);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(height);
    }
  });

  test("labels stay inside the box", () => {
    const corner = labelPosition({ x: 0, y: 0 }, 400, 200);
    expect(corner.left).toBeCloseTo(14);
    expect(corner.top).toBeCloseTo(7);
    const middle = labelPosition({ x: 200, y: 118 }, 400, 200);
    expect(middle.left).toBeCloseTo(50);
    expect(middle.top).toBeCloseTo(50);
  });
});

describe("bins", () => {
  test("attainment reads against plan, growth against flat", () => {
    expect([90, 97, 100, 103, 110].map((v) => mapBin(v, "attainment"))).toEqual(
      [0, 1, 2, 3, 4],
    );
    expect([-10, -3, 0, 3, 10].map((v) => mapBin(v, "growth"))).toEqual([
      0, 1, 2, 3, 4,
    ]);
  });
});

describe("dots", () => {
  const focus = {
    selected: "de" as const,
    hover: "fr" as const,
    inScope: new Set<MarketId>(["de", "fr", "it"]),
  };
  test("states", () => {
    expect(dotState(null, focus)).toBe("land");
    expect(dotState("de", focus)).toBe("picked");
    expect(dotState("fr", focus)).toBe("hover");
    expect(dotState("it", focus)).toBe("in");
    expect(dotState("us", focus)).toBe("out");
  });

  test("the lattice decodes land and markets from the red level and skips transparent pixels", () => {
    const width = 14;
    const height = 7;
    const pixels = new Uint8ClampedArray(width * height * 4);
    const paint = (x: number, y: number, red: number) =>
      pixels.set([red, 0, 0, 255], (y * width + x) * 4);
    paint(3, 3, LAND_RED);
    paint(10, 3, marketRed(MARKET_IDS.indexOf("de")));
    expect(sampleLattice(pixels, width, height)).toEqual([
      { x: 3.5, y: 3.5, market: null },
      { x: 10.5, y: 3.5, market: "de" },
    ]);
  });
});

test("incomplete pixel buffers fail before classifying a dot", () => {
  expect(() => sampleLattice([], 14, 7)).toThrow(/pixel buffer/);
});
