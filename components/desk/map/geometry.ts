/*
Country projections and label anchors for the geography map.
Labels flip below northern markets when there is too little room above the anchor.
CSS clamps the horizontal position using the rendered label width.
*/

export {
  type Box,
  type Projection,
  type Viewport,
  mapHeight,
  projectionOf,
  viewportOf,
  project,
  labelPosition,
};

type Box = { x: number; y: number; w: number; h: number };
type Projection = { scale: number; dx: number; dy: number };
type Viewport = { width: number; height: number; projection: Projection };
type Point = { x: number; y: number };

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

const LABEL_HEIGHT = 24;
const LABEL_LIFT = 14;

const labelPosition = (
  point: Point,
  width: number,
  height: number,
): { left: number; top: number } => {
  const above = point.y - LABEL_LIFT - LABEL_HEIGHT;
  const top = above < 0 ? point.y + LABEL_LIFT : above;
  return {
    left: (Math.max(0, Math.min(width, point.x)) / width) * 100,
    top: (Math.max(0, Math.min(height - LABEL_HEIGHT, top)) / height) * 100,
  };
};
