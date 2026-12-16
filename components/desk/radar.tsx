/*
A comparison of two or three markets ranked against all markets on five measures.

The outer edge represents first place. Only the first selector changes the board's market.
The selectors, chart and table share the same series order.
Each selector updates its own URL key. Changing the first market also preserves an implicit comparison.
*/

"use client";

export { RadarFrame };

import { ScrollArea } from "@ui/scroll-area";
import { useState } from "react";
import { Frame } from "@desk/frame";
import { useView } from "@desk/use-view";
import { DataTable, Radar as RadarIcon } from "@ui/icons";
import { IconSwap } from "@ui/icon-swap";
import { NativeSelect, NativeSelectOption } from "@ui/native-select";
import type { RadarAxis, RadarMarket, RadarModel } from "@server/analysis";
import { compact, count, formatPeriod, percent } from "@domain/format";
import { isMarketId, type MarketId } from "@domain/ids";
import { cn } from "@ui/utils";

const AXIS_LABEL: Record<RadarAxis, string> = {
  revenue: "Revenue",
  growth: "YoY",
  attainment: "Attainment",
  units: "Units",
  portfolioShare: "Portfolio share",
};
const AXIS_VALUE: Record<RadarAxis, (n: number) => string> = {
  revenue: (n) => compact(n),
  growth: (n) => percent(n, true),
  attainment: (n) => percent(n),
  units: count,
  portfolioShare: (n) => percent(n),
};

const SERIES = {
  primary: {
    label: "First market",
    dash: undefined,
    line: "fill-ink/7 stroke-ink",
    text: "fill-ink",
  },
  comparison: {
    label: "Compare with",
    dash: "5 3",
    line: "fill-none stroke-muted",
    text: "fill-muted",
  },
  third: {
    label: "Third market",
    dash: "1 3",
    line: "fill-none stroke-graphite",
    text: "fill-graphite",
  },
};
type SeriesKey = keyof typeof SERIES;
type Series = { key: SeriesKey; market: RadarMarket };

const seriesOf = ({ primary, comparison, third }: RadarModel): Series[] => {
  const series: Series[] = [
    { key: "primary", market: primary },
    { key: "comparison", market: comparison },
  ];
  if (third) series.push({ key: "third", market: third });
  return series;
};

const RADIUS = 88;
const CENTER = { x: 150, y: 136 };
const LABEL_GAP = 14;
const RINGS = [0.25, 0.5, 0.75, 1] as const;

const hundredth = (n: number): number => Math.round(n * 100) / 100;
const pointAt = (index: number, axes: number, r: number): [number, number] => {
  const angle = (index * 2 * Math.PI) / axes;
  return [
    hundredth(CENTER.x + Math.sin(angle) * r),
    hundredth(CENTER.y - Math.cos(angle) * r),
  ];
};
const polygon = (reaches: readonly number[]): string =>
  reaches
    .map((reach, i) => pointAt(i, reaches.length, reach * RADIUS).join(","))
    .join(" ");
const anchorOf = (x: number): "start" | "end" | "middle" =>
  x > CENTER.x + 8 ? "start" : x < CENTER.x - 8 ? "end" : "middle";

function RadarFrame({ model }: { model: RadarModel }) {
  const { view, update } = useView();
  const [table, setTable] = useState(false);
  const { primary, comparison, third } = model;
  const series = seriesOf(model);
  const first = view.place.type === "market" ? view.place.id : primary.id;
  const explicit = view.compare === first ? null : view.compare;
  const next = model.markets.find(
    (market) =>
      market.id !== first && market.id !== (explicit ?? comparison.id),
  );

  const select: Record<SeriesKey, (id: MarketId) => void> = {
    primary: (id) =>
      update({
        place: { type: "market", id },
        evidence: false,
        ...(explicit === null ? { compare: comparison.id } : {}),
      }),
    comparison: (id) => update({ compare: id }),
    third: (id) => update({ compare2: id }),
  };

  return (
    <Frame
      title="Market comparison"
      flush={table}
      tools={
        <>
          {next && (
            <button
              type="button"
              aria-expanded={third !== null}
              onClick={() => update({ compare2: third ? null : next.id })}
              className="h-8 rounded-control px-2 text-xs font-medium text-ink-2 hover:bg-hover hover:text-ink"
            >
              {third ? "Remove comparison" : "Add comparison"}
            </button>
          )}
          <IconSwap
            label="Show ranks as a table"
            returnLabel="Show radar chart"
            pressed={table}
            onPressedChange={setTable}
            off={<DataTable size={16} />}
            on={<RadarIcon size={16} />}
          />
        </>
      }
    >
      <div className={cn("@container/choices", table && "mx-3 mt-3")}>
        <div
          className={cn(
            "grid grid-cols-1 gap-2",
            third
              ? "@min-[532px]/choices:grid-cols-3 pointer-coarse:@max-[620px]/choices:grid-cols-1"
              : "@min-[356px]/choices:grid-cols-2 pointer-coarse:@max-[412px]/choices:grid-cols-1",
          )}
        >
          {series.map(({ key, market }) => (
            <MarketSelect
              key={key}
              seriesKey={key}
              value={market.id}
              markets={model.markets.filter((candidate) =>
                series.every(
                  (s) => s.key === key || s.market.id !== candidate.id,
                ),
              )}
              onSelect={select[key]}
            />
          ))}
        </div>
      </div>
      {table ? (
        <RankTable model={model} series={series} />
      ) : (
        <RadarPlot axes={model.axes} series={series} />
      )}
      <p className={cn("mt-2 text-xs text-muted", table && "px-3 pb-2")}>
        Rank among {model.markets.length} markets
        {!table && " · #1 at the edge"} · {formatPeriod(model.period)}
      </p>
    </Frame>
  );
}

function MarketSelect({
  seriesKey,
  value,
  markets,
  onSelect,
}: {
  seriesKey: SeriesKey;
  value: MarketId;
  markets: readonly RadarMarket[];
  onSelect: (id: MarketId) => void;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 [&>div]:w-full">
      <svg aria-hidden="true" viewBox="-6 -6 12 12" className="size-3">
        <Marker seriesKey={seriesKey} />
      </svg>
      <NativeSelect
        aria-label={SERIES[seriesKey].label}
        size="sm"
        value={value}
        onChange={(event) => {
          if (isMarketId(event.target.value)) onSelect(event.target.value);
        }}
      >
        {markets.map((m) => (
          <NativeSelectOption key={m.id} value={m.id}>
            {m.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

function Marker({ seriesKey }: { seriesKey: SeriesKey }) {
  switch (seriesKey) {
    case "primary":
      return (
        <circle r={3.5} strokeWidth={1.5} className="fill-lime stroke-ink" />
      );
    case "comparison":
      return (
        <rect
          x={-3}
          y={-3}
          width={6}
          height={6}
          strokeWidth={1.5}
          className="fill-surface stroke-muted"
        />
      );
    case "third":
      return <path d="M0,-4.5 L4,3 L-4,3 Z" className="fill-graphite" />;
    default:
      return seriesKey satisfies never;
  }
}

function RadarPlot({ axes, series }: { axes: RadarAxis[]; series: Series[] }) {
  const summary = series
    .map(
      ({ market }) =>
        `${market.name} ranks ${axes.map((axis) => `${AXIS_LABEL[axis]} ${market.scores[axis].rank}`).join(", ")}`,
    )
    .join(". ");
  const reaches = (m: RadarMarket) => axes.map((axis) => m.scores[axis].reach);
  return (
    <svg
      viewBox={series.length === 3 ? "-28 0 356 268" : "0 0 300 268"}
      role="img"
      aria-label={summary}
      className="mx-auto mt-2 block max-h-73 w-full overflow-visible @max-[300px]:-mx-2 @max-[300px]:w-[calc(100%+1rem)]"
    >
      {RINGS.map((r) => (
        <polygon
          key={r}
          points={polygon(axes.map(() => r))}
          className={cn(
            "fill-none",
            r === 1 ? "stroke-line-strong" : "stroke-line",
          )}
        />
      ))}
      {axes.map((axis, i) => {
        const [x, y] = pointAt(i, axes.length, RADIUS);
        const [tx, ty] = pointAt(i, axes.length, RADIUS + LABEL_GAP);
        const lines = AXIS_LABEL[axis].split(" ");
        return (
          <g key={axis}>
            <line
              x1={CENTER.x}
              y1={CENTER.y}
              x2={x}
              y2={y}
              className="stroke-line"
            />
            <text
              x={tx}
              y={ty - 6 - (lines.length - 1) * 12}
              textAnchor={anchorOf(tx)}
              className="fill-ink-2 text-[11.5px] font-medium @max-[300px]:text-[13px]"
            >
              {lines.map((word, index) => (
                <tspan key={word} x={tx} dy={index === 0 ? 0 : 12}>
                  {word}
                </tspan>
              ))}
            </text>
            <text
              x={tx}
              y={ty + 8}
              textAnchor={anchorOf(tx)}
              className="text-[11px] font-semibold @max-[300px]:text-[12.5px]"
            >
              {series.map(({ key, market }, index) => (
                <tspan
                  key={key}
                  dx={index === 0 ? 0 : 4}
                  className={SERIES[key].text}
                >
                  #{market.scores[axis].rank}
                </tspan>
              ))}
            </text>
          </g>
        );
      })}
      {series.map(({ key, market }) => (
        <polygon
          key={key}
          points={polygon(reaches(market))}
          strokeWidth={key === "primary" ? 1.75 : 1.5}
          strokeDasharray={SERIES[key].dash}
          strokeLinejoin="round"
          strokeLinecap="round"
          className={SERIES[key].line}
        />
      ))}
      {series.map(({ key, market }) =>
        axes.map((axis, i) => {
          const [x, y] = pointAt(
            i,
            axes.length,
            market.scores[axis].reach * RADIUS,
          );
          return (
            <g key={`${key}-${axis}`} transform={`translate(${x} ${y})`}>
              <Marker seriesKey={key} />
            </g>
          );
        }),
      )}
    </svg>
  );
}

function RankTable({ model, series }: { model: RadarModel; series: Series[] }) {
  return (
    <ScrollArea
      orientation="horizontal"
      className="mt-2"
      viewportProps={{ "aria-label": "Comparison columns" }}
    >
      <table className="w-full border-separate border-spacing-0 text-right whitespace-nowrap @max-xs:[&_tr>:not(:first-child)]:pl-1.25 @max-xs:[&_tr>:not(:last-child)]:pr-1.25">
        <caption className="sr-only">
          Values and ranks among {model.markets.length} markets,{" "}
          {formatPeriod(model.period)}
        </caption>
        <thead>
          <tr className="text-xs text-muted">
            <th
              scope="col"
              className="sticky top-0 left-0 z-10 h-8 rounded-l-chip bg-surface-2 px-3 text-left font-medium"
            >
              Measure
            </th>
            {series.map(({ market }) => (
              <th
                key={market.id}
                scope="col"
                className="sticky top-0 h-8 bg-surface-2 px-3 font-medium last:rounded-r-chip"
              >
                {market.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {model.axes.map((axis) => (
            <tr
              key={axis}
              className="*:h-10 *:border-b *:px-3 last:*:border-transparent"
            >
              <th
                scope="row"
                className="sticky left-0 bg-surface text-left font-normal"
              >
                {AXIS_LABEL[axis]}
              </th>
              {series.map(({ market: m }) => (
                <td key={m.id}>
                  {AXIS_VALUE[axis](m.scores[axis].value)}
                  <span className="ml-1 text-xs text-muted">
                    #{m.scores[axis].rank}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollArea>
  );
}
