/*
Shared Desk presentation for titled frames, compact trends, status and signed changes.
*/

export { Frame, Spark, StatusMark, MarketStatusMark, Delta, BrandMark };

import { useId, type ReactNode } from "react";
import { AlertCircle, AlertTriangle, CheckCircle } from "@ui/icons";
import { formatPeriodLong, toneOf, type Tone } from "@domain/format";
import { sparkPath } from "@ui/geometry";
import { PERIODS, type Period, type Status } from "@domain/ids";
import type { MarketStatus } from "@domain/market-status";
import { cn } from "@ui/utils";

function Frame({
  title,
  icon,
  tools,
  toolsClassName,
  flush = false,
  className,
  children,
}: {
  title: ReactNode;
  icon?: ReactNode;
  tools?: ReactNode;
  toolsClassName?: string;
  flush?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "flex min-w-0 flex-col rounded-frame bg-surface-2 shadow-ring",
        className,
      )}
    >
      <header className="flex min-h-11 flex-wrap items-center gap-2 py-2 pr-1 pl-4 has-[button.size-8]:py-1.5">
        <h2
          id={titleId}
          tabIndex={-1}
          className="flex min-h-7 min-w-0 items-center gap-2 rounded-chip leading-tight font-medium [&_svg]:text-ink-2"
        >
          {icon}
          {title}
        </h2>
        {tools && (
          <div
            className={cn(
              "ml-auto flex max-w-full flex-wrap items-center justify-end gap-1",
              toolsClassName,
            )}
          >
            {tools}
          </div>
        )}
      </header>
      <div
        className={cn(
          "@container mx-1 mb-1 min-w-0 flex-1 rounded-inset bg-surface shadow-ring",
          flush ? "p-1" : "p-4",
        )}
      >
        {children}
      </div>
    </section>
  );
}

type Trend = {
  label: string;
  values: readonly number[];
  format: (value: number) => string;
  period: Period;
  selected: number;
};

function trendSummary({
  label,
  values,
  format,
  period,
  selected,
}: Trend): string | null {
  const first = values[0];
  const last = values.at(-1);
  const current = values[selected];
  const start = PERIODS.indexOf(period) - selected;
  const from = PERIODS[start];
  const to = PERIODS[start + values.length - 1];
  if (
    first === undefined ||
    last === undefined ||
    current === undefined ||
    !from ||
    !to
  )
    return null;

  const direction =
    first === last
      ? "no net change"
      : last > first
        ? "up overall"
        : "down overall";
  return [
    `${label}, ${values.length}-month trend, ${direction}.`,
    `${format(first)} in ${formatPeriodLong(from)} to ${format(last)} in ${formatPeriodLong(to)}.`,
    `Low ${format(Math.min(...values))}, high ${format(Math.max(...values))}.`,
    `Selected ${formatPeriodLong(period)}, ${format(current)}.`,
  ].join(" ");
}

function Spark({
  baseline,
  width,
  height = 32,
  area = true,
  ...trend
}: Trend & {
  baseline?: number;
  width?: number;
  height?: number;
  area?: boolean;
}) {
  const summary = trendSummary(trend);
  if (!summary)
    return <span className="sr-only">{trend.label} trend unavailable.</span>;
  const box = width ?? 100;
  const spark = sparkPath(trend.values, box, height, baseline);
  const point = spark.points[trend.selected];
  return (
    <svg
      role="img"
      aria-label={summary}
      viewBox={`0 0 ${box} ${height}`}
      preserveAspectRatio="none"
      width={width}
      height={height}
      className={cn("block overflow-visible", width === undefined && "w-full")}
    >
      {spark.baselineY !== null && (
        <line
          x1={0}
          x2={box}
          y1={spark.baselineY}
          y2={spark.baselineY}
          strokeDasharray="2 2"
          vectorEffect="non-scaling-stroke"
          className="stroke-line-strong"
        />
      )}
      {area && <path d={spark.area} className="fill-ink/6" />}
      <path
        d={spark.line}
        fill="none"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        className="stroke-ink"
      />
      {point && <Dot x={point.x} y={point.y} />}
    </svg>
  );
}

function Dot({ x, y }: { x: number; y: number }) {
  const d = `M${x},${y}h0`;
  return (
    <>
      <path
        d={d}
        strokeWidth={8.5}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        className="stroke-ink"
      />
      <path
        d={d}
        strokeWidth={5.5}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        className="stroke-lime"
      />
    </>
  );
}

const statusMarks: Record<
  Status,
  { word: string; Icon: typeof CheckCircle; color: string }
> = {
  on_track: { word: "On track", Icon: CheckCircle, color: "text-positive" },
  at_risk: { word: "At risk", Icon: AlertTriangle, color: "text-warning" },
  off_track: { word: "Off track", Icon: AlertCircle, color: "text-negative" },
};

function StatusMark({ status }: { status: Status }) {
  const { word, Icon, color } = statusMarks[status];
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-ink-2">
      <Icon size={14} aria-hidden className={color} />
      {word}
    </span>
  );
}

function MarketStatusMark({ status }: { status: MarketStatus }) {
  switch (status.type) {
    case "snapshot":
      return <StatusMark status={status.status} />;
    case "plan":
      return status.met ? (
        <span className="inline-flex items-center gap-1 text-ink-2">
          <CheckCircle size={14} aria-hidden className="text-positive" />
          Met
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-ink-2">
          <AlertTriangle size={14} aria-hidden className="text-warning" />
          Below
        </span>
      );
    default:
      return status satisfies never;
  }
}

const toneColors: Record<Tone, string> = {
  positive: "text-positive",
  negative: "text-negative",
  neutral: "text-muted",
};

function Delta({
  value,
  format,
}: {
  value: number;
  format: (value: number) => string;
}) {
  return (
    <span className={cn("tabular-nums", toneColors[toneOf(value)])}>
      {format(value)}
    </span>
  );
}

function BrandMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={24}
      height={24}
      className="flex-none"
    >
      <rect width={24} height={24} rx={7} className="fill-action" />
      <rect
        x={6}
        y={12}
        width={3}
        height={6}
        rx={1.5}
        className="fill-surface/55"
      />
      <rect
        x={10.5}
        y={9}
        width={3}
        height={9}
        rx={1.5}
        className="fill-surface/80"
      />
      <rect x={15} y={6} width={3} height={12} rx={1.5} className="fill-lime" />
    </svg>
  );
}
