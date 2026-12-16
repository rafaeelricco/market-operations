/*
Monthly revenue against forecast and the prior year for the visible window.

The header totals the whole window. The chart and table share the same points and select a month in the URL.
Keyboard navigation moves focus within the current window while the server refreshes the selection.
*/

"use client";

export { RevenueFrame };

import { ScrollArea } from "@ui/scroll-area";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import { Delta, Frame } from "@desk/frame";
import { useView } from "@desk/use-view";
import { ChartBar, ChevronRight, DataTable } from "@ui/icons";
import { glideRows } from "@ui/glide-list";
import { IconSwap } from "@ui/icon-swap";
import { Toggle } from "@ui/toggle";
import {
  compact,
  dollars,
  formatPeriod,
  formatPeriodTick,
  percent,
  toneOf,
  type Tone,
  type Money,
} from "@domain/format";
import type { Period } from "@domain/ids";
import type { RevenueModel, RevenuePoint } from "@server/overview";
import {
  columnForKey,
  columnLabel,
  revenueLayout,
  type RevenueLayout,
} from "@desk/revenue-layout";
import { cn } from "@ui/utils";
import { MONTHS } from "@domain/view";

const CHART_HEIGHT = 306;
const FALLBACK_WIDTH = 760;

function RevenueFrame({ model }: { model: RevenueModel }) {
  const { update } = useView();
  const [asTable, setAsTable] = useState(false);
  const money: Money = model.exact ? dollars : compact;
  const last = model.points.at(-1);
  return (
    <Frame
      title="Revenue performance"
      flush={asTable}
      tools={
        <>
          <Toggle
            label="Chart range"
            values={MONTHS}
            value={model.months}
            labelOf={(months) => `${months}M`}
            onChange={(months) => update({ months })}
          />
          <IconSwap
            label="Show as table"
            returnLabel="Show revenue chart"
            pressed={asTable}
            onPressedChange={setAsTable}
            off={<DataTable size={16} />}
            on={<ChartBar size={16} />}
          />
        </>
      }
    >
      <div
        className={cn(
          "flex flex-wrap items-end justify-between gap-x-6 gap-y-3",
          asTable && "px-3 pt-3",
        )}
      >
        <div className="grid gap-1">
          <span className="text-xs text-muted">
            {model.points.length} months
            {last && ` to ${formatPeriod(last.period)}`} · {model.scope}
          </span>
          <strong className="font-display text-3xl leading-tight font-medium tracking-tight">
            {money(model.totals.actual)}
          </strong>
          <span className="text-ink-2">
            <span className="font-medium">
              <Delta value={model.totals.gap} format={(v) => money(v, true)} />
            </span>{" "}
            vs forecast
            <span aria-hidden="true" className="mx-2 text-line-strong">
              ·
            </span>
            <span className="font-medium">
              <Delta
                value={model.totals.growth}
                format={(v) => percent(v, true)}
              />
            </span>{" "}
            vs prior year
          </span>
        </div>
        {!asTable && <Legend />}
      </div>
      {asTable ? (
        <RevenueTable model={model} money={money} />
      ) : (
        <RevenueChart model={model} money={money} />
      )}
    </Frame>
  );
}

function Legend() {
  return (
    <ul
      aria-label="Legend"
      className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2"
    >
      <li className="flex items-center gap-2 whitespace-nowrap">
        <i
          aria-hidden="true"
          className="h-3 w-2 rounded-t-xs border-b border-line-strong bg-bar"
        />
        Actual
      </li>
      <li className="flex items-center gap-2 whitespace-nowrap">
        <i aria-hidden="true" className="h-0.5 w-3 rounded-full bg-ink" />
        Forecast
      </li>
      <li className="flex items-center gap-2 whitespace-nowrap">
        <i
          aria-hidden="true"
          className="size-2 rounded-full border-2 border-ink-2"
        />
        Prior year
      </li>
      <li className="flex items-center gap-2 whitespace-nowrap">
        <i
          aria-hidden="true"
          className="flex h-2.5 w-1 flex-col overflow-hidden rounded-xs"
        >
          <span className="flex-1 bg-positive" />
          <span className="flex-1 bg-negative" />
        </i>
        Gap to forecast
      </li>
    </ul>
  );
}

function useWidth(
  fallback: number,
): [RefObject<HTMLDivElement | null>, number] {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [box, width];
}

const gapFills: Record<Tone, string> = {
  positive: "fill-positive",
  negative: "fill-negative",
  neutral: "fill-line-strong",
};
const gapTexts: Record<Tone, string> = {
  positive: "fill-positive",
  negative: "fill-negative",
  neutral: "fill-muted",
};

function RevenueChart({ model, money }: { model: RevenueModel; money: Money }) {
  const { update } = useView();
  const [box, width] = useWidth(FALLBACK_WIDTH);
  const [hover, setHover] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const index = model.selectedIndex;
  const layout = revenueLayout(model.points, width, CHART_HEIGHT, index);
  const selected = model.points[index];
  const hovered =
    hover !== null && hover !== index ? model.points[hover] : undefined;

  const select = (period: Period) => update({ period });

  function moveWithKey(event: KeyboardEvent<SVGRectElement>, i: number) {
    const target = columnForKey(event.key, i, model.points.length);
    const point = target === null ? undefined : model.points[target];
    if (target === null || !point) return;
    event.preventDefault();
    svg.current
      ?.querySelector<SVGRectElement>(`[data-column="${target}"]`)
      ?.focus();
    select(point.period);
  }

  function hoverWithMouse(event: PointerEvent<SVGRectElement>, i: number) {
    if (event.pointerType === "mouse") setHover(i);
  }

  return (
    <div
      ref={box}
      className="relative mt-1"
      onPointerLeave={() => setHover(null)}
    >
      <svg
        ref={svg}
        width={layout.width}
        height={layout.height}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        role="group"
        aria-label={`Monthly revenue for ${model.scope}. Arrow keys change the selected month.`}
        className="block overflow-visible"
      >
        <Axes layout={layout} selected={selected} money={money} />
        {hovered && hover !== null && (
          <rect
            aria-hidden="true"
            x={hover * layout.band + 2}
            y={layout.top - 10}
            width={layout.band - 4}
            height={layout.labelY - layout.top + 16}
            rx={8}
            className="fill-hover"
          />
        )}
        <g aria-hidden="true">
          {layout.columns.map((c, i) => (
            <path
              key={c.period}
              d={c.bar}
              className={
                c.selected
                  ? "fill-action"
                  : i === hover
                    ? "fill-line-strong"
                    : "fill-bar"
              }
            />
          ))}
          {layout.columns.map((c) => (
            <circle
              key={c.period}
              cx={c.cx}
              cy={c.priorY}
              r={layout.priorRadius}
              strokeWidth={1.5}
              className="fill-surface stroke-ink-2"
            />
          ))}
          {layout.columns.map((c) => (
            <ForecastTick
              key={c.period}
              x={c.cx}
              y={c.forecastY}
              half={layout.barWidth / 2}
              selected={c.selected}
            />
          ))}
          {layout.columns.map((c, i) => (
            <rect
              key={c.period}
              x={c.cx - layout.barWidth / 4}
              width={layout.barWidth / 2}
              y={c.gap.y}
              height={c.gap.height}
              rx={1.5}
              className={cn(
                gapFills[c.gap.tone],
                i === index ? "opacity-100" : "opacity-70",
              )}
            />
          ))}
          {layout.columns.map(
            (c) =>
              c.tick && (
                <text
                  key={c.period}
                  x={c.cx}
                  y={layout.labelY}
                  textAnchor="middle"
                  className={cn(
                    "text-xs",
                    c.selected ? "fill-ink font-semibold" : "fill-muted",
                  )}
                >
                  {c.tick}
                </text>
              ),
          )}
        </g>
        {layout.columns.map((c, i) => {
          const point = model.points[i];
          return (
            point && (
              <rect
                key={c.period}
                data-column={i}
                x={c.x}
                y={layout.top - 12}
                width={layout.band}
                height={layout.labelY - layout.top + 18}
                role="button"
                tabIndex={c.selected ? 0 : -1}
                aria-pressed={c.selected}
                aria-label={columnLabel(point, money)}
                className="cursor-pointer fill-transparent outline-none"
                onPointerEnter={(event) => hoverWithMouse(event, i)}
                onFocus={(event) =>
                  setFocused(
                    event.currentTarget.matches(":focus-visible") ? i : null,
                  )
                }
                onBlur={() => setFocused(null)}
                onKeyDown={(event) => moveWithKey(event, i)}
                onClick={() => select(c.period)}
              />
            )
          );
        })}
        {focused !== null && (
          <rect
            aria-hidden="true"
            x={focused * layout.band + 1}
            y={layout.top - 11}
            width={layout.band - 2}
            height={layout.labelY - layout.top + 16}
            rx={8}
            strokeWidth={2}
            className="pointer-events-none fill-none stroke-ink"
          />
        )}
      </svg>
      {selected && layout.chip && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 z-10 h-6.5 w-full"
          style={{ top: layout.chip.y }}
        >
          {/* Keep the pointer on the bar. Only the text box can slide at the plot edges. */}
          <span
            className="absolute left-0 inline-flex h-full items-center gap-1 rounded-control bg-lime px-2 text-xs font-medium whitespace-nowrap text-lime-ink shadow-ring"
            style={{
              translate: `clamp(-8px, calc(${layout.chip.x}px - 50%), calc(${layout.plotWidth + 8}px - 100%))`,
            }}
          >
            {formatPeriodTick(selected.period, true)}
            <b className="font-semibold text-ink">{money(selected.actual)}</b>
          </span>
          <i
            className="absolute -bottom-1 -ml-1 size-2 rotate-45 rounded-br-xs bg-lime"
            style={{ left: layout.chip.x }}
          />
        </span>
      )}
      {hovered && hover !== null && (
        <Tip point={hovered} at={layout.columns[hover]?.tip} money={money} />
      )}
      {model.months > 6 && <MonthStepper model={model} select={select} />}
    </div>
  );
}

function MonthStepper({
  model,
  select,
}: {
  model: RevenueModel;
  select: (period: Period) => void;
}) {
  const { points, selectedIndex: index } = model;
  const current = points[index];
  if (!current) return null;
  const previous = points[index - 1];
  const next = points[index + 1];
  const control =
    "inline-flex h-10 items-center justify-center gap-1 rounded-control px-2 text-xs font-medium text-ink-2 shadow-ring hover:bg-hover disabled:opacity-40";
  return (
    <div
      role="group"
      aria-label="Select chart month"
      className={cn(
        "mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2",
        model.months === 24 ? "@min-[632px]:hidden" : "@min-[344px]:hidden",
      )}
    >
      <button
        type="button"
        aria-label="Previous month"
        className={control}
        disabled={!previous}
        onClick={() => previous && select(previous.period)}
      >
        <ChevronRight size={14} aria-hidden className="rotate-180" /> Prev
      </button>
      <span aria-live="polite" className="text-xs font-medium">
        {formatPeriod(current.period)}
      </span>
      <button
        type="button"
        aria-label="Next month"
        className={control}
        disabled={!next}
        onClick={() => next && select(next.period)}
      >
        Next <ChevronRight size={14} aria-hidden />
      </button>
    </div>
  );
}

function Axes({
  layout,
  selected,
  money,
}: {
  layout: RevenueLayout;
  selected: RevenuePoint | undefined;
  money: Money;
}) {
  const labelX = layout.width - 4;
  return (
    <g aria-hidden="true" className="text-xs">
      {layout.grid.map((line) => (
        <g key={line.value}>
          <line
            x1={0}
            x2={layout.plotWidth}
            y1={line.y}
            y2={line.y}
            strokeDasharray="2 4"
            className="stroke-line"
          />
          <text
            x={labelX}
            y={line.y}
            dy=".32em"
            textAnchor="end"
            className="fill-muted"
          >
            {compact(line.value)}
          </text>
        </g>
      ))}
      <line
        x1={0}
        x2={layout.plotWidth}
        y1={layout.base}
        y2={layout.base}
        className="stroke-line-strong"
      />
      <line
        x1={0}
        x2={layout.plotWidth}
        y1={layout.gapY}
        y2={layout.gapY}
        className="stroke-line"
      />
      <text
        x={labelX}
        y={layout.gapTop - 2}
        textAnchor="end"
        className="fill-muted"
      >
        Gap
      </text>
      {selected && (
        <text
          x={labelX}
          y={layout.gapY}
          dy=".32em"
          textAnchor="end"
          className={cn("font-semibold", gapTexts[toneOf(selected.gap)])}
        >
          {money(selected.gap, true)}
        </text>
      )}
    </g>
  );
}

function ForecastTick({
  x,
  y,
  half,
  selected,
}: {
  x: number;
  y: number;
  half: number;
  selected: boolean;
}) {
  if (!selected) {
    return (
      <line
        x1={x - half - 3}
        x2={x + half + 3}
        y1={y}
        y2={y}
        strokeWidth={2}
        strokeLinecap="round"
        className="stroke-ink"
      />
    );
  }
  return (
    <>
      <line
        x1={x - half - 4}
        x2={x + half + 4}
        y1={y}
        y2={y}
        strokeWidth={5.5}
        strokeLinecap="round"
        className="stroke-action"
      />
      <line
        x1={x - half - 3}
        x2={x + half + 3}
        y1={y}
        y2={y}
        strokeWidth={2.5}
        strokeLinecap="round"
        className="stroke-lime"
      />
    </>
  );
}

function Tip({
  point,
  at,
  money,
}: {
  point: RevenuePoint;
  at: { x: number; y: number } | undefined;
  money: Money;
}) {
  if (!at) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-20 grid min-w-44 -translate-x-1/2 gap-1 rounded-inset bg-action p-3 text-xs text-white/70 shadow-floating"
      style={{ left: at.x, top: at.y }}
    >
      <strong className="mb-0.5 font-semibold text-white">
        {formatPeriod(point.period)}
      </strong>
      <TipRow label="Actual" value={money(point.actual)} />
      <TipRow label="Forecast" value={money(point.forecast)} />
      <TipRow label="Gap" value={money(point.gap, true)} />
      <TipRow label="Prior year" value={money(point.priorYear)} />
    </div>
  );
}

function TipRow({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex justify-between gap-4">
      {label}
      <b className="font-medium text-white">{value}</b>
    </span>
  );
}

function RevenueTable({ model, money }: { model: RevenueModel; money: Money }) {
  const { update } = useView();
  const selected = model.points[model.selectedIndex]?.period;
  return (
    <ScrollArea
      orientation="both"
      className={cn(glideRows, "mt-3 max-h-[65dvh]")}
      viewportClassName="scroll-pt-8"
      viewportProps={{ "aria-label": "Monthly revenue table" }}
    >
      <table className="w-full border-separate border-spacing-0 whitespace-nowrap tabular-nums">
        <caption className="sr-only">
          Monthly revenue, forecast and prior year for {model.scope}
        </caption>
        <thead>
          <tr className="[&>th]:sticky [&>th]:top-0 [&>th]:z-20 [&>th]:h-8 [&>th]:bg-surface-2 [&>th]:px-3 [&>th]:text-end [&>th]:text-xs [&>th]:font-medium [&>th]:text-muted [&>th:first-child]:rounded-l-chip [&>th:first-child]:text-start [&>th:last-child]:rounded-r-chip">
            <th scope="col" className="left-0 z-30!">
              Month
            </th>
            <th scope="col">Actual</th>
            <th scope="col">Forecast</th>
            <th scope="col">Gap</th>
            <th scope="col">Prior year</th>
            <th scope="col">YoY</th>
          </tr>
        </thead>
        <tbody>
          {model.points.toReversed().map((point) => {
            const current = point.period === selected;
            return (
              <tr
                key={point.period}
                aria-current={current ? "true" : undefined}
                className="*:h-10 *:px-3 *:whitespace-nowrap [&>td]:text-end"
              >
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-surface text-start font-medium"
                >
                  <button
                    type="button"
                    onClick={() => update({ period: point.period })}
                    className="h-8 hover:underline focus-visible:-outline-offset-1"
                  >
                    {formatPeriod(point.period)}
                  </button>
                </th>
                <td>{money(point.actual)}</td>
                <td>{money(point.forecast)}</td>
                <td>
                  <Delta value={point.gap} format={(v) => money(v, true)} />
                </td>
                <td>{money(point.priorYear)}</td>
                <td>
                  <Delta
                    value={point.growth}
                    format={(v) => percent(v, true)}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </ScrollArea>
  );
}
