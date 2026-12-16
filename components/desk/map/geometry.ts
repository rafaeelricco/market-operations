/*
Projection and pointer selection rules for the dot map.

    frame  --> projectionOf --> screen coordinates
    pixels --> sampleLattice --> dotState --> land or a market's visual state

Selection takes precedence over hover.
*/

export {
  type Box,
  type Projection,
  type Viewport,
  type DotState,
  type LatticeDot,
  mapHeight,
  projectionOf,
  viewportOf,
  project,
  labelPosition,
  dotState,
  LAND_RED,
  marketRed,
  sampleLattice,
};

import { MARKET_IDS, type MarketId } from "@domain/ids";

type Box = { x: number; y: number; w: number; h: number };
type Projection = { scale: number; dx: number; dy: number };
type Viewport = { width: number; height: number; projection: Projection };
type Point = { x: number; y: number };

// Match the radar’s maximum plot height on wide boards.
const MAX_MAP_HEIGHT = 292;
const mapHeight = (width: number, compact: boolean): number =>
  Math.min(MAX_MAP_HEIGHT, Math.round(width / (compact ? 1.7 : 2.05)));

const projectionOf = (
  frame: Box,
  width: number,
  height: number,
): Projection => {
  const scale = Math.min(width / frame.w, height / frame.h);
  return {
    scale,
    dx: (width - frame.w * scale) / 2 - frame.x * scale,
    dy: (height - frame.h * scale) / 2 - frame.y * scale,
  };
};

const viewportOf = (
  frame: Box,
  compact: boolean,
  width: number,
  height = mapHeight(width, compact),
): Viewport => {
  const projection = projectionOf(frame, width, height);
  return { width, height, projection };
};

const project = (
  { scale, dx, dy }: Projection,
  [x, y]: readonly [number, number],
): Point => ({
  x: x * scale + dx,
  y: y * scale + dy,
});

const LABEL_HALF_WIDTH = 56;
const LABEL_LIFT = 18;
const LABEL_MIN_TOP = 14;

const labelPosition = (
  point: Point,
  width: number,
  height: number,
): { left: number; top: number } => ({
  left:
    (Math.max(LABEL_HALF_WIDTH, Math.min(width - LABEL_HALF_WIDTH, point.x)) /
      width) *
    100,
  top: (Math.max(LABEL_MIN_TOP, point.y - LABEL_LIFT) / height) * 100,
});

type DotState = "land" | "out" | "in" | "hover" | "picked";
type DotFocus = {
  selected: MarketId | null;
  hover: MarketId | null;
  inScope: ReadonlySet<MarketId>;
};

const dotState = (market: MarketId | null, focus: DotFocus): DotState => {
  if (market === null) return "land";
  if (market === focus.selected) return "picked";
  if (market === focus.hover) return "hover";
  return focus.inScope.has(market) ? "in" : "out";
};

const LATTICE_PITCH = 7;

const LAND_RED = 8;
const marketRed = (index: number): number => 24 + index * 16;
const marketOfRed = (red: number): MarketId | null =>
  red < 16 ? null : (MARKET_IDS[Math.round((red - 24) / 16)] ?? null);

const MIN_ALPHA = 140;

type LatticeDot = { x: number; y: number; market: MarketId | null };

const latticeRows = (height: number): number[] =>
  Array.from(
    {
      length: Math.max(
        0,
        Math.ceil((height - LATTICE_PITCH / 2) / LATTICE_PITCH),
      ),
    },
    (_, i) => LATTICE_PITCH / 2 + i * LATTICE_PITCH,
  );

const latticeColumns = (width: number, row: number): number[] => {
  const start = LATTICE_PITCH / 2 + (row % 2) * (LATTICE_PITCH / 2);
  return Array.from(
    { length: Math.max(0, Math.ceil((width - start) / LATTICE_PITCH)) },
    (_, i) => start + i * LATTICE_PITCH,
  );
};

const sampleLattice = (
  pixels: ArrayLike<number>,
  width: number,
  height: number,
): LatticeDot[] =>
  latticeRows(height).flatMap((y, row) =>
    latticeColumns(width, row).flatMap((x) => {
      const at = (Math.floor(y) * width + Math.floor(x)) * 4;
      const alpha = pixels[at + 3];
      const red = pixels[at];
      if (alpha === undefined || red === undefined)
        throw new Error("Map pixel buffer is shorter than its dimensions");
      return alpha < MIN_ALPHA ? [] : [{ x, y, market: marketOfRed(red) }];
    }),
  );
