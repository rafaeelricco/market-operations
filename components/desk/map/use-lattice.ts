/*
The map shows its land outline until it has a measurable viewport and sampled dots.
Each observed element owns its resize subscription.
*/

export { useLattice };

import { useCallback, useState, type RefCallback } from "react";
import type { FrameId } from "@server/analysis";
import {
  viewportOf,
  type Box,
  type LatticeDot,
  type Viewport,
} from "@desk/map/geometry";
import { rasterise } from "@desk/map/rasterise";
import { FRAMES } from "@desk/map/world";

const DEFAULT_WIDTH = 520;

type Lattice = Viewport & {
  dots: readonly LatticeDot[] | null;
};

type ObservedLattice = Lattice & {
  observePlot: RefCallback<HTMLDivElement>;
};

function useLattice(frame: FrameId, compact: boolean): ObservedLattice {
  const box = FRAMES[frame];
  const [measured, setMeasured] = useState<Lattice | null>(null);

  const observePlot = useCallback(
    (node: HTMLDivElement) =>
      observeMapSize(node, (width, height) => {
        setMeasured(measureLattice(box, compact, width, height));
      }),
    [box, compact],
  );

  const lattice = measured ?? {
    ...viewportOf(box, compact, DEFAULT_WIDTH),
    dots: null,
  };

  return { observePlot, ...lattice };
}

function measureLattice(
  frame: Box,
  compact: boolean,
  width: number,
  height: number,
): Lattice | null {
  if (width <= 0) return null;

  const viewport = viewportOf(frame, compact, width, height);
  if (viewport.height <= 0) return null;

  return { ...viewport, dots: rasterise(viewport) };
}

function observeMapSize(
  node: HTMLDivElement,
  onSize: (width: number, height: number) => void,
): () => void {
  let active = true;
  let lastWidth = 0;
  let lastHeight = 0;

  const observer = new ResizeObserver(([entry]) => {
    if (!active || !entry) return;

    const width = Math.round(entry.contentRect.width);
    const height = Math.round(entry.contentRect.height);
    if (width === lastWidth && height === lastHeight) return;

    lastWidth = width;
    lastHeight = height;
    onSize(width, height);
  });

  observer.observe(node);
  return () => {
    active = false;
    observer.disconnect();
  };
}
