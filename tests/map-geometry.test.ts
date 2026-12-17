import { describe, expect, test } from "vitest"
import { project, projectionOf } from "@desk/map/geometry"
import { frameIdOf } from "@server/analysis"
import { catalog } from "@server/catalog"
import { mapBin } from "@domain/scales"
import { MARKET_IDS, type MarketId, type RegionId } from "@domain/ids"
import { FRAMES, world } from "@desk/map/world"

const regionOf = (id: MarketId): RegionId => catalog.markets[id].regionId

describe("frames", () => {
  test("a market zooms to its region while the portfolio shows the world", () => {
    expect(frameIdOf({ type: "portfolio" }, regionOf)).toBe("world")
    expect(frameIdOf({ type: "region", id: "apac" }, regionOf)).toBe("apac")
    expect(frameIdOf({ type: "market", id: "de" }, regionOf)).toBe("eu")
  })

  test("all market anchors fit both the world and regional frames on a narrow phone", () => {
    const width = 256
    const height = 125
    for (const id of MARKET_IDS) {
      for (const frame of ["world", regionOf(id)] as const) {
        const projection = projectionOf(FRAMES[frame], width, height)
        const { x, y } = project(projection, world.markets[id].anchor)
        const label = `${id} on the ${frame} map`
        expect(x, label).toBeGreaterThan(0)
        expect(x, label).toBeLessThan(width)
        expect(y, label).toBeGreaterThan(0)
        expect(y, label).toBeLessThan(height)
      }
    }
  })
})

describe("bins", () => {
  test("map bins center attainment on 100% and growth on zero", () => {
    expect([90, 97, 100, 103, 110].map((v) => mapBin(v, "attainment"))).toEqual([0, 1, 2, 3, 4])
    expect([-9, -5, -3, -1, 0, 1, 3, 5, 9].map((v) => mapBin(v, "growth"))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4])
  })
})
