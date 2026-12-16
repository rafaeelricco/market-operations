/*
The selected month's KPI cards pair figures with comparisons and mark the month on the trend lines.
Top movers drill into a market or toggle a product filter within the selected market.
*/

"use client";

export { Kpis };

import type { ReactNode } from "react";
import { Delta, Frame, Spark } from "@desk/frame";
import { useView } from "@desk/use-view";
import { glideRows } from "@ui/glide-list";
import { Banknote, ChevronRight, Flag, Target, TrendUp } from "@ui/icons";
import { compact, dollars, formatPeriod, percent } from "@domain/format";
import type { Status } from "@domain/ids";
import type {
  Attention,
  KpisModel,
  Mover,
  RevenueChange,
} from "@server/overview";
import { cn } from "@ui/utils";

function Kpis({ model }: { model: KpisModel }) {
  const selection = { period: model.period, selected: model.sparkSelected };
  return (
    <div
      className="@container/kpis"
      role="group"
      aria-label={`Key figures, ${model.scope}, ${formatPeriod(model.period)}`}
    >
      <div className="grid grid-cols-2 gap-[var(--board-gap)] @min-[52rem]/kpis:grid-cols-4">
        <Kpi
          label="Revenue"
          icon={<Banknote size={16} />}
          value={compact(model.revenue.actual)}
          note={<RevenueNote change={model.revenue.change} />}
          chart={
            <Spark
              {...selection}
              label={`Revenue for ${model.scope}`}
              values={model.revenue.spark}
              format={dollars}
            />
          }
        />
        <Kpi
          label="Forecast attainment"
          icon={<Target size={16} />}
          value={percent(model.attainment.attainment)}
          note={
            <>
              <Delta
                value={model.attainment.gap}
                format={(v) => compact(v, true)}
              />{" "}
              vs forecast
            </>
          }
          chart={
            <Spark
              {...selection}
              label={`Forecast attainment for ${model.scope}`}
              values={model.attainment.spark}
              format={percent}
              baseline={100}
              area={false}
            />
          }
        />
        <Kpi
          label="Year over year"
          icon={<TrendUp size={16} />}
          value={percent(model.growth.growth, true)}
          note={`vs ${compact(model.growth.priorYear)} last year`}
          chart={
            <Spark
              {...selection}
              label={`Year-over-year revenue growth for ${model.scope}`}
              values={model.growth.spark}
              format={(value) => percent(value, true)}
              baseline={0}
              area={false}
            />
          }
        />
        <Kpi
          label="Needs attention"
          icon={<Flag size={16} />}
          value={model.attention.count}
          unit={`of ${model.attention.of}`}
          note={<AttentionNote attention={model.attention} />}
          chart={<Cells cells={model.attention.cells} />}
        />
      </div>
      <TopMovers movers={model.growth.movers} />
    </div>
  );
}

function Kpi({
  label,
  icon,
  value,
  unit,
  note,
  chart,
}: {
  label: string;
  icon: ReactNode;
  value: ReactNode;
  unit?: string;
  note: ReactNode;
  chart: ReactNode;
}) {
  return (
    <Frame
      title={label}
      className="[&_h2]:text-ink-2 @max-[22rem]/kpis:[&_h2]:text-xs @max-lg/kpis:[&>header]:pr-3"
      toolsClassName="hidden @lg/kpis:flex"
      tools={
        <span aria-hidden="true" className="flex px-3 text-ink-2">
          {icon}
        </span>
      }
    >
      <div className="flex h-full flex-col">
        <strong className="flex items-baseline gap-1 font-display text-2xl leading-tight font-medium tracking-tight whitespace-nowrap @lg/kpis:text-3xl">
          {value}
          {unit && (
            <small className="font-sans text-sm font-normal tracking-normal text-muted">
              {unit}
            </small>
          )}
        </strong>
        <p className="mt-1 text-xs text-pretty text-ink-2">{note}</p>
        <div className="mt-auto flex h-10 items-end pt-3">{chart}</div>
      </div>
    </Frame>
  );
}

function RevenueNote({ change }: { change: RevenueChange }) {
  switch (change.type) {
    case "previous":
      return (
        <>
          <Delta value={change.delta} format={(v) => compact(v, true)} /> vs{" "}
          {formatPeriod(change.period)}
        </>
      );
    case "first":
      return "First month in range";
    default:
      return change satisfies never;
  }
}

function TopMovers({ movers }: { movers: readonly Mover[] }) {
  const first = movers[0];
  if (!first) return null;
  return (
    <section
      aria-label="Top movers"
      className="mt-(--board-gap) flex flex-col gap-1 rounded-frame bg-surface-2 p-1 shadow-ring @min-[52rem]/kpis:flex-row"
    >
      <header className="flex items-center justify-between gap-2 px-3 py-1">
        <h2 className="font-medium">Top movers</h2>
        <span className="text-xs text-ink-2">
          {first.type === "market" ? "Markets" : "Products"} · YoY
        </span>
      </header>
      <ol className={cn(glideRows, "flex flex-1 gap-1")}>
        {movers.map((mover, rank) => (
          <li key={rank} className="flex min-w-0 flex-1">
            <MoverButton mover={mover} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function MoverButton({ mover }: { mover: Mover }) {
  const { view, update } = useView();
  const selected = mover.type === "product" && view.product === mover.id;
  const select = () => {
    switch (mover.type) {
      case "market":
        return update({ place: { type: "market", id: mover.id } });
      case "product":
        return update({ product: selected ? null : mover.id });
      default:
        return mover satisfies never;
    }
  };
  return (
    <button
      type="button"
      data-glide-item
      data-selected={selected || undefined}
      aria-pressed={mover.type === "product" ? selected : undefined}
      onClick={select}
      className={cn(
        "flex w-full flex-col items-start justify-between gap-1 rounded-inset bg-surface px-2 py-2 text-left font-medium shadow-ring pointer-coarse:min-h-11",
        "@min-[40rem]/kpis:flex-row @min-[40rem]/kpis:items-center @min-[40rem]/kpis:px-3",
      )}
    >
      <span>{mover.name}</span>
      <span className="flex w-full items-center justify-between gap-1 @min-[40rem]/kpis:w-auto">
        <Delta value={mover.growth} format={(v) => percent(v, true)} />
        <ChevronRight size={14} aria-hidden className="text-muted" />
      </span>
      <span className="sr-only">
        revenue year over year.{" "}
        {mover.type === "market" ? "View market" : "Filter by product"}
      </span>
    </button>
  );
}

function AttentionNote({ attention }: { attention: Attention }) {
  switch (attention.type) {
    case "products":
      return <>below forecast in {attention.market}</>;
    case "snapshot":
      return (
        <>
          <span className="text-negative">{attention.offTrack} off track</span>{" "}
          · <span className="text-warning">{attention.atRisk} at risk</span>
        </>
      );
    case "plan":
      return <>below forecast in {formatPeriod(attention.period)}</>;
    default:
      return attention satisfies never;
  }
}

const cellColors: Record<Status, string> = {
  off_track: "bg-negative",
  at_risk: "bg-warning",
  on_track: "bg-recessed shadow-ring",
};

function Cells({ cells }: { cells: readonly Status[] }) {
  return (
    <span aria-hidden="true" className="mb-1 flex h-6 w-full gap-1">
      {cells.map((cell, i) => (
        <i
          key={i}
          className={cn("min-w-0 flex-1 rounded-xs", cellColors[cell])}
        />
      ))}
    </span>
  );
}
