// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createLoader } from "nuqs/server";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { mapHeight } from "@desk/map/geometry";
import { MapFrame } from "@desk/map/map";
import { viewOf, viewParsers } from "@desk/query";
import { ViewProvider } from "@desk/use-view";
import { mapModel } from "@server/analysis";

const load = createLoader(viewParsers);
const map = (query = "", compact = false) => (
  <NuqsTestingAdapter searchParams={query}>
    <ViewProvider>
      <MapFrame model={mapModel(viewOf(load(query)))} compact={compact} />
    </ViewProvider>
  </NuqsTestingAdapter>
);

type Resize = (
  entries: { contentRect: { width: number; height: number } }[],
) => void;

let observer: {
  resize(width: number, height?: number): void;
  disconnect(): void;
};
class MapObserver {
  readonly disconnect = vi.fn();
  readonly observe = vi.fn();

  constructor(report: Resize) {
    observer = {
      disconnect: this.disconnect,
      resize: (width, height = mapHeight(width, false)) =>
        act(() => report([{ contentRect: { width, height } }])),
    };
  }
}

const context = {
  fill: vi.fn(),
  setTransform: vi.fn(),
  getImageData: vi.fn(
    (_x: number, _y: number, width: number, height: number) => ({
      data: new Uint8ClampedArray(width * height * 4).fill(255),
    }),
  ),
};
const getContext = HTMLCanvasElement.prototype.getContext;

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", MapObserver);
  vi.stubGlobal("Path2D", class {});
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    value: () => context,
  });
});

afterEach(() => {
  cleanup();
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    value: getContext,
  });
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const image = () => screen.getByRole("img", { name: /Use the list view/ });
const outline = () => image().querySelector(":scope > path");

test("server render and zero dimensions keep the outline without reading pixels", () => {
  expect(renderToString(map())).toContain('class="fill-land"');
  render(map());
  expect(outline()).toBeInTheDocument();
  observer.resize(0);
  observer.resize(1);
  expect(context.getImageData).not.toHaveBeenCalled();
  expect(outline()).toBeInTheDocument();
});

test("the outline remains visible if canvas is unavailable", () => {
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    value: () => null,
  });
  render(map());
  observer.resize(82);
  expect(image()).toHaveAttribute("viewBox", "0 0 82 40");
  expect(outline()).toBeInTheDocument();
  expect(context.getImageData).not.toHaveBeenCalled();
});

test("only a new positive size samples dots, including recovery after collapse", () => {
  const { rerender } = render(map());
  observer.resize(41);
  expect(context.getImageData).toHaveBeenCalledWith(0, 0, 41, 20);
  expect(image().querySelector("circle")).toBeInTheDocument();
  expect(outline()).toBeNull();
  rerender(map("?metric=growth"));
  observer.resize(41.2);
  expect(context.getImageData).toHaveBeenCalledOnce();
  observer.resize(82);
  expect(context.getImageData).toHaveBeenLastCalledWith(0, 0, 82, 40);
  observer.resize(0);
  expect(outline()).toBeInTheDocument();
  expect(context.getImageData).toHaveBeenCalledTimes(2);
  observer.resize(82);
  expect(context.getImageData).toHaveBeenCalledTimes(3);
});

test("changing frame or aspect ratio drops old dots and ignores late measurements", () => {
  const { rerender, unmount } = render(map());
  const world = observer;
  world.resize(34);
  rerender(map("?market=de"));
  expect(world.disconnect).toHaveBeenCalledOnce();
  world.resize(70);
  expect(context.getImageData).toHaveBeenCalledOnce();
  expect(outline()).toBeInTheDocument();
  observer.resize(34);
  expect(context.getImageData).toHaveBeenCalledTimes(2);
  rerender(map("?market=de", true));
  expect(outline()).toBeInTheDocument();
  observer.resize(34, 20);
  expect(context.getImageData).toHaveBeenLastCalledWith(0, 0, 34, 20);
  unmount();
  expect(observer.disconnect).toHaveBeenCalledOnce();
  observer.resize(120);
  expect(context.getImageData).toHaveBeenCalledTimes(3);
});

test("a change to the neighboring chart height reprojects the map", () => {
  render(map());
  observer.resize(410, 148);
  expect(image()).toHaveAttribute("viewBox", "0 0 410 148");
  observer.resize(410, 212);
  expect(image()).toHaveAttribute("viewBox", "0 0 410 212");
  expect(context.getImageData).toHaveBeenCalledTimes(2);
});
