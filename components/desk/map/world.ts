/*
Country outlines, label anchors and map frames in a 2000 × 920 coordinate space.
The simplified paths come from Natural Earth admin-0 countries (public domain).
*/

export { world, FRAMES, BIN_COLOR }

import { z } from "zod"
import raw from "@desk/map/world.json"
import { MARKET_IDS } from "@domain/ids"
import type { MapBin } from "@domain/scales"
import type { FrameId } from "@server/analysis"
import type { Box } from "@desk/map/geometry"

const shapeSchema = z.object({
  d: z.string(),
  anchor: z.tuple([z.number(), z.number()]),
})

const worldSchema = z.object({
  land: z.string(),
  markets: z.record(z.enum(MARKET_IDS), shapeSchema),
})

type World = z.infer<typeof worldSchema>

const world: World = worldSchema.parse(raw)

const BIN_COLOR: Record<MapBin, string> = {
  0: "var(--color-negative)",
  1: "color-mix(in oklab, var(--color-negative) 55%, transparent)",
  2: "color-mix(in oklab, var(--color-muted) 70%, transparent)",
  3: "color-mix(in oklab, var(--color-positive) 55%, transparent)",
  4: "var(--color-positive)",
}

const FRAMES: Record<FrameId, Box> = {
  world: { x: 40, y: -30, w: 1920, h: 800 },
  eu: { x: 912, y: 104, w: 210, h: 176 },
  na: { x: 110, y: -40, w: 690, h: 430 },
  latam: { x: 350, y: 268, w: 500, h: 460 },
  apac: { x: 1330, y: 140, w: 530, h: 640 },
}
