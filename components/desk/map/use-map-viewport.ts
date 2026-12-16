/*
The map projects every frame into the latest usable plot size.
The first render uses the same dimensions on server and client. A hidden plot keeps its last measurement.
*/

export { useMapViewport };

import { useCallback, useState, type RefCallback } from "react";
import { viewportOf, type Viewport } from "@desk/map/geometry";
import { FRAMES } from "@desk/map/world";
import type { FrameId } from "@server/analysis";

const DEFAULT_WIDTH = 520;

type PlotSize = Pick<Viewport, "width" | "height">;
type MapViewport = Viewport & { observePlot: RefCallback<HTMLDivElement> };

function useMapViewport(frame: FrameId, compact: boolean): MapViewport {
  const [size, setSize] = useState<PlotSize | null>(null);
  const observePlot = useCallback((node: HTMLDivElement) => {
    let active = true;
    const observer = new ResizeObserver(([entry]) => {
      if (!active || !entry) return;
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      if (width <= 0 || height <= 0) return;
      setSize((last) =>
        last?.width === width && last.height === height
          ? last
          : { width, height },
      );
    });
    observer.observe(node);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, []);

  return {
    observePlot,
    ...viewportOf(
      FRAMES[frame],
      compact,
      size?.width ?? DEFAULT_WIDTH,
      size?.height,
    ),
  };
}
