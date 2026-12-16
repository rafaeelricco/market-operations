/*
The geography frame shows attainment or growth as a dot map or a ranked market list.

Each frame and aspect ratio owns a fresh dot map. Changes to the metric only recolor the dots.
*/

"use client";

export { MapFrame };

import { ScrollArea } from "@ui/scroll-area";
import { useState } from "react";
import { Frame, MarketStatusMark } from "@desk/frame";
import { useView } from "@desk/use-view";
import { Globe, List, Map as MapIcon } from "@ui/icons";
import { glideRows } from "@ui/glide-list";
import { IconSwap } from "@ui/icon-swap";
import { Toggle } from "@ui/toggle";
import { MAP_BINS, MAP_KEY, type MapBin } from "@domain/scales";
import type { MapMarket, MapModel } from "@server/analysis";
import { percent } from "@domain/format";
import type { MarketId } from "@domain/ids";
import {
  dotState,
  labelPosition,
  project,
  type DotState,
} from "@desk/map/geometry";
import { useLattice } from "@desk/map/use-lattice";
import { METRICS, type Metric } from "@domain/view";
import { cn } from "@ui/utils";
import { world } from "@desk/map/world";

const METRIC_LABEL: Record<Metric, string> = {
  attainment: "Attainment",
  growth: "YoY growth",
};
const METRIC_TITLE: Record<Metric, string> = {
  attainment: "Forecast attainment",
  growth: "Year-over-year growth",
};

const BIN_FILL: Record<MapBin, string> = {
  0: "fill-negative",
  1: "fill-negative/50",
  2: "fill-muted/45",
  3: "fill-positive/55",
  4: "fill-positive",
};
const BIN_SWATCH: Record<MapBin, string> = {
  0: "bg-negative",
  1: "bg-negative/50",
  2: "bg-muted/45",
  3: "bg-positive/55",
  4: "bg-positive",
};

const dotClass = (state: DotState, bin: MapBin | null): string => {
  switch (state) {
    case "land":
      return "fill-land";
    case "out":
      return "fill-line-strong";
    case "in":
      return bin === null ? "fill-land" : BIN_FILL[bin];
    case "hover":
      return cn(bin === null ? "fill-land" : BIN_FILL[bin], "brightness-90");
    case "picked":
      return "fill-lime stroke-ink stroke-1";
    default:
      return state satisfies never;
  }
};

const valueText = (m: MapMarket, metric: Metric) =>
  percent(m.value, metric === "growth");

function MapFrame({
  model,
  compact = false,
}: {
  model: MapModel;
  compact?: boolean;
}) {
  const { update } = useView();
  const [list, setList] = useState(false);
  const metric = model.metric;

  function select(m: MapMarket) {
    update({
      place:
        m.id === model.selected
          ? { type: "region", id: m.regionId }
          : { type: "market", id: m.id },
      evidence: false,
    });
  }

  return (
    <Frame
      title="Geography"
      flush={list}
      className={cn(
        !list &&
          "@min-[720px]/main:self-stretch @min-[720px]/main:[&>div]:flex @min-[720px]/main:[&>div]:flex-col",
      )}
      tools={
        <>
          <Toggle
            label="Map measure"
            value={metric}
            values={METRICS}
            labelOf={(m) => METRIC_LABEL[m]}
            onChange={(m) => update({ metric: m })}
          />
          <IconSwap
            label="Show markets as a list"
            returnLabel="Show map"
            pressed={list}
            onPressedChange={setList}
            className="pointer-coarse:h-10 pointer-coarse:w-auto pointer-coarse:px-2 @max-[720px]/main:w-auto @max-[720px]/main:px-2"
            off={
              <>
                <List size={16} />
                <span className="ml-1 hidden text-xs pointer-coarse:inline @max-[720px]/main:inline">
                  List
                </span>
              </>
            }
            on={
              <>
                <MapIcon size={16} />
                <span className="ml-1 hidden text-xs pointer-coarse:inline @max-[720px]/main:inline">
                  Map
                </span>
              </>
            }
          />
        </>
      }
    >
      <div
        className={cn(
          "flex min-h-7 items-center justify-between gap-2 text-xs text-muted",
          list && "mx-3 mt-3 mb-2",
        )}
      >
        <span className="font-medium text-ink-2">{model.frameName}</span>
        {model.frame !== "world" && (
          <button
            type="button"
            onClick={() =>
              update({ place: { type: "portfolio" }, evidence: false })
            }
            className="inline-flex h-7 items-center gap-1 rounded-chip px-2 font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
          >
            <Globe size={14} aria-hidden />
            Show world
          </button>
        )}
      </div>
      {list ? (
        <MarketList model={model} onSelect={select} />
      ) : (
        <DotMap
          key={`${model.frame}-${compact}`}
          model={model}
          compact={compact}
          onSelect={select}
        />
      )}
      {!list && <MapLegend metric={metric} />}
    </Frame>
  );
}

function MapLegend({ metric }: { metric: Metric }) {
  return (
    <ul
      aria-label={`${METRIC_TITLE[metric]} scale`}
      className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted"
    >
      {MAP_BINS.map((bin) => (
        <li
          key={bin}
          className="inline-flex items-center gap-2 whitespace-nowrap"
        >
          <i
            aria-hidden="true"
            className={cn("size-2 rounded-full", BIN_SWATCH[bin])}
          />
          {MAP_KEY[metric][bin]}
        </li>
      ))}
    </ul>
  );
}

function MarketList({
  model,
  onSelect,
}: {
  model: MapModel;
  onSelect: (m: MapMarket) => void;
}) {
  return (
    <ScrollArea
      orientation="both"
      className={cn(glideRows, "max-h-[65dvh] @min-[720px]/main:max-h-88")}
      viewportProps={{ "aria-label": "Geography table" }}
    >
      <table className="w-full border-separate border-spacing-0 text-right whitespace-nowrap @max-xs:[&_tr>:not(:first-child)]:pl-1.25 @max-xs:[&_tr>:not(:last-child)]:pr-1.25">
        <caption className="sr-only">
          {METRIC_TITLE[model.metric]} by market, {model.scopeName}
        </caption>
        <thead>
          <tr className="text-xs font-medium text-muted">
            <th
              scope="col"
              className="sticky top-0 left-0 z-30 h-8 rounded-l-chip bg-surface-2 px-3 text-left font-medium"
            >
              Market
            </th>
            <th
              scope="col"
              className="sticky top-0 z-20 h-8 bg-surface-2 px-3 font-medium"
            >
              {METRIC_LABEL[model.metric]}
            </th>
            <th
              scope="col"
              className="sticky top-0 z-20 h-8 rounded-r-chip bg-surface-2 px-3 text-left font-medium"
            >
              {model.snapshot ? "Status" : "Plan"}
            </th>
          </tr>
        </thead>
        <tbody>
          {model.list.map((m) => {
            const current = m.id === model.selected;
            return (
              <tr
                key={m.id}
                aria-current={current || undefined}
                className="*:h-10 *:px-3"
              >
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-surface text-left font-medium"
                >
                  <button
                    type="button"
                    onClick={() => onSelect(m)}
                    className="h-10 w-full rounded-chip text-left hover:underline focus-visible:-outline-offset-1"
                  >
                    {m.name}
                  </button>
                </th>
                <td>{valueText(m, model.metric)}</td>
                <td className="text-left">
                  <MarketStatusMark status={m.status} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </ScrollArea>
  );
}

function DotMap({
  model,
  compact,
  onSelect,
}: {
  model: MapModel;
  compact: boolean;
  onSelect: (m: MapMarket) => void;
}) {
  const [hover, setHover] = useState<MarketId | null>(null);
  const { observePlot, width, height, projection, dots } = useLattice(
    model.frame,
    compact,
  );
  const byId = new Map(model.markets.map((m) => [m.id, m]));
  const focus = {
    selected: model.selected,
    hover,
    inScope: new Set(model.list.map((m) => m.id)),
  };
  const labelledId = hover ?? model.selected;
  const labelled = labelledId === null ? undefined : byId.get(labelledId);
  const world2screen = `translate(${projection.dx} ${projection.dy}) scale(${projection.scale})`;

  return (
    <div
      ref={observePlot}
      className={cn(
        "relative mt-1 mb-3 w-full max-h-73 @min-[720px]/main:min-h-30 @min-[720px]/main:max-h-none @min-[720px]/main:flex-1 @min-[720px]/main:aspect-auto",
        compact ? "aspect-[1.7]" : "aspect-[2.05]",
      )}
      onPointerLeave={() => setHover(null)}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="absolute inset-0 h-full w-full overflow-visible"
        role="img"
        aria-label={`${METRIC_TITLE[model.metric]}. ${model.list.map((m) => `${m.name} ${valueText(m, model.metric)}`).join(", ")}. Use the list view to select a market with the keyboard.`}
      >
        {dots === null ? (
          <path d={world.land} transform={world2screen} className="fill-land" />
        ) : (
          dots.map((dot, i) => {
            const market =
              dot.market === null ? undefined : byId.get(dot.market);
            const state = dotState(dot.market, focus);
            return (
              <circle
                key={i}
                cx={dot.x}
                cy={dot.y}
                r={state === "picked" ? 2.9 : 2.35}
                className={cn(
                  "transition-colors duration-200 ease-desk motion-reduce:transition-none",
                  dotClass(state, market?.bin ?? null),
                )}
              />
            );
          })
        )}
        <g transform={world2screen}>
          {model.markets.map((m) => (
            <path
              key={m.id}
              d={world.markets[m.id].d}
              className="cursor-pointer fill-transparent"
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setHover(m.id);
              }}
              onClick={() => onSelect(m)}
            />
          ))}
        </g>
      </svg>
      {labelled && (
        <MapLabel
          market={labelled}
          metric={model.metric}
          picked={labelled.id === model.selected}
          position={labelPosition(
            project(projection, world.markets[labelled.id].anchor),
            width,
            height,
          )}
          onSelect={onSelect}
        />
      )}
    </div>
  );
}

function MapLabel({
  market,
  metric,
  picked,
  position,
  onSelect,
}: {
  market: MapMarket;
  metric: Metric;
  picked: boolean;
  position: { left: number; top: number };
  onSelect: (m: MapMarket) => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${market.name}, ${valueText(market, metric)}`}
      aria-pressed={picked}
      onClick={() => onSelect(market)}
      style={{ left: `${position.left}%`, top: `${position.top}%` }}
      className={cn(
        "absolute z-10 inline-flex h-6 -translate-x-1/2 -translate-y-full items-center gap-2 rounded-control px-2 text-xs font-medium whitespace-nowrap shadow-floating",
        picked ? "bg-action text-surface" : "bg-surface text-ink",
      )}
    >
      {market.name}
      <b className={cn("font-semibold", picked && "text-lime")}>
        {valueText(market, metric)}
      </b>
    </button>
  );
}
