/*
The selected month's KPI cards pair each figure with its comparison and mark that month on the trend lines.
*/

"use client";

export { Kpis };

import type { ReactNode } from "react";
import { Delta, Frame, Spark } from "@desk/frame";
import { useView } from "@desk/use-view";
import { Banknote, Flag, Target, TrendUp } from "@ui/icons";
import { compact, formatPeriod, percent } from "@domain/format";
import type { Status } from "@domain/ids";
import type {
  Attention,
  KpisModel,
  Mover,
  RevenueChange,
} from "@server/overview";
import { cn } from "@ui/utils";

function Kpis({ model }: { model: KpisModel }) {
  const spark = model.sparkSelected;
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
          chart={<Spark values={model.revenue.spark} selected={spark} />}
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
              values={model.attainment.spark}
              selected={spark}
              baseline={100}
              area={false}
            />
          }
        />
        <Kpi
          label="Year over year"
          icon={<TrendUp size={16} />}
          value={percent(model.growth.growth, true)}
          note={
            model.growth.leader ? (
              <LeaderNote leader={model.growth.leader} />
            ) : (
              "vs prior year"
            )
          }
          chart={
            <Spark
              values={model.growth.spark}
              selected={spark}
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

function LeaderNote({ leader }: { leader: Mover }) {
  const { update } = useView();
  const select = () => {
    switch (leader.type) {
      case "market":
        return update({ place: { type: "market", id: leader.id } });
      case "product":
        return update({ product: leader.id });
      default:
        return leader satisfies never;
    }
  };
  return (
    <>
      <button
        type="button"
        onClick={select}
        className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
      >
        {leader.name}
      </button>{" "}
      moved most,{" "}
      <Delta value={leader.growth} format={(v) => percent(v, true)} />
    </>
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
