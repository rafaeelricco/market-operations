/*
A comparison of two markets ranked against all markets on five measures.

The outer edge represents first place. The first selector changes the board's market and the second
chooses the comparison market.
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
  const { update } = useView();
  const [table, setTable] = useState(false);
  const { primary, comparison } = model;

  return (
    <Frame
      title="Market comparison"
      flush={table}
      tools={
        <IconSwap
          label="Show ranks as a table"
          returnLabel="Show radar chart"
          pressed={table}
          onPressedChange={setTable}
          off={<DataTable size={16} />}
          on={<RadarIcon size={16} />}
        />
      }
    >
      <div className={cn("@container/choices", table && "mx-3 mt-3")}>
        <div className="grid grid-cols-1 items-center gap-2 @min-[356px]/choices:grid-cols-[1fr_auto_1fr] pointer-coarse:@max-[412px]/choices:grid-cols-1">
          <div className="grid grid-cols-[auto_1fr] items-center gap-2 [&>div]:w-full">
            <span aria-hidden="true" className="size-2.5 rounded-xs bg-ink" />
            <MarketSelect
              label="First market"
              value={primary.id}
              markets={model.markets.filter((m) => m.id !== comparison.id)}
              onSelect={(id) =>
                update({ place: { type: "market", id }, evidence: false })
              }
            />
          </div>
          <span
            aria-hidden="true"
            className="hidden text-xs text-muted @min-[356px]/choices:block pointer-coarse:@max-[412px]/choices:hidden"
          >
            vs
          </span>
          <div className="grid grid-cols-[auto_1fr] items-center gap-2 [&>div]:w-full">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-xs inset-ring inset-ring-muted"
            />
            <MarketSelect
              label="Compare with"
              value={comparison.id}
              markets={model.markets.filter((m) => m.id !== primary.id)}
              onSelect={(id) => update({ compare: id })}
            />
          </div>
        </div>
      </div>
      {table ? <RankTable model={model} /> : <RadarPlot model={model} />}
      <p className={cn("mt-2 text-xs text-muted", table && "px-3 pb-2")}>
        Rank among {model.markets.length} markets
        {!table && " · #1 at the edge"} · {formatPeriod(model.period)}
      </p>
    </Frame>
  );
}

function MarketSelect({
  label,
  value,
  markets,
  onSelect,
}: {
  label: string;
  value: MarketId;
  markets: readonly RadarMarket[];
  onSelect: (id: MarketId) => void;
}) {
  return (
    <NativeSelect
      aria-label={label}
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
  );
}

function RadarPlot({ model }: { model: RadarModel }) {
  const { axes, primary, comparison } = model;
  const summary = [primary, comparison]
    .map(
      (m) =>
        `${m.name} ranks ${axes.map((axis) => `${AXIS_LABEL[axis]} ${m.scores[axis].rank}`).join(", ")}`,
    )
    .join(". ");
  const reaches = (m: RadarMarket) => axes.map((axis) => m.scores[axis].reach);
  return (
    <svg
      viewBox="0 0 300 268"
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
              <tspan className="fill-ink">#{primary.scores[axis].rank}</tspan>
              <tspan dx={6} className="fill-muted">
                #{comparison.scores[axis].rank}
              </tspan>
            </text>
          </g>
        );
      })}
      <polygon
        points={polygon(reaches(comparison))}
        strokeWidth={1.5}
        strokeDasharray="4 3"
        strokeLinejoin="round"
        className="fill-none stroke-muted"
      />
      <polygon
        points={polygon(reaches(primary))}
        strokeWidth={1.75}
        strokeLinejoin="round"
        className="fill-ink/7 stroke-ink"
      />
      {[comparison, primary].map((m) =>
        axes.map((axis, i) => {
          const [x, y] = pointAt(i, axes.length, m.scores[axis].reach * RADIUS);
          const isPrimary = m.id === primary.id;
          return (
            <circle
              key={`${m.id}-${axis}`}
              cx={x}
              cy={y}
              r={isPrimary ? 3.5 : 2.75}
              strokeWidth={1.5}
              className={
                isPrimary ? "fill-lime stroke-ink" : "fill-surface stroke-muted"
              }
            />
          );
        }),
      )}
    </svg>
  );
}

function RankTable({ model }: { model: RadarModel }) {
  const { primary, comparison } = model;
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
            <th
              scope="col"
              className="sticky top-0 h-8 bg-surface-2 px-3 font-medium"
            >
              {primary.name}
            </th>
            <th
              scope="col"
              className="sticky top-0 h-8 rounded-r-chip bg-surface-2 px-3 font-medium"
            >
              {comparison.name}
            </th>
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
              {[primary, comparison].map((m) => (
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
