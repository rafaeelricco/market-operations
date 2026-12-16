/*
The canvas encodes land and markets in the red channel for lattice sampling.
*/

export { rasterise };

import { MARKET_IDS } from "@domain/ids";
import {
  LAND_RED,
  marketRed,
  sampleLattice,
  type LatticeDot,
  type Viewport,
} from "@desk/map/geometry";
import { world } from "@desk/map/world";

function rasterise({
  width,
  height,
  projection: { scale, dx, dy },
}: Viewport): readonly LatticeDot[] | null {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.setTransform(scale, 0, 0, scale, dx, dy);
  context.fillStyle = `rgb(${LAND_RED},0,0)`;
  context.fill(new Path2D(world.land), "evenodd");
  MARKET_IDS.forEach((id, i) => {
    context.fillStyle = `rgb(${marketRed(i)},0,0)`;
    context.fill(new Path2D(world.markets[id].d), "evenodd");
  });
  return sampleLattice(
    context.getImageData(0, 0, width, height).data,
    width,
    height,
  );
}
