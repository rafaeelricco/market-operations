/*
The selected month's KPI cards pair figures with comparisons and mark the month on the trend lines.
*/

export { Kpis }

import "server-only"
import type { ReactNode } from "react"
import { Delta, Frame } from "@desk/frame"
import { attentionStrip } from "@desk/inline-charts"
import { Spark } from "@desk/spark-chart"
import { TopMovers } from "@desk/top-movers"
import { Banknote, Flag, Target, TrendUp } from "@ui/icons"
import { compact, dollars, formatPeriod, percent } from "@domain/format"
import type { Attention, KpisModel, RevenueChange } from "@server/overview"

function Kpis({ model }: { model: KpisModel }) {
  const selection = { period: model.period, selected: model.sparkSelected }
  return (
    <div className="@container/kpis" role="group" aria-label={`Key figures, ${model.scope}, ${formatPeriod(model.period)}`}>
      <div className="grid grid-cols-2 gap-[var(--board-gap)] @min-[52rem]/kpis:grid-cols-4">
        <Kpi
          label="Revenue"
          icon={<Banknote size={16} />}
          value={compact(model.revenue.actual)}
          note={<RevenueNote change={model.revenue.change} />}
          chart={<Spark {...selection} label={`Revenue for ${model.scope}`} values={model.revenue.spark} format={dollars} area />}
        />
        <Kpi
          label="Forecast attainment"
          icon={<Target size={16} />}
          value={percent(model.attainment.attainment)}
          note={
            <>
              <Delta value={model.attainment.gap} format={(v) => compact(v, true)} /> vs forecast
            </>
          }
          chart={<Spark {...selection} label={`Forecast attainment for ${model.scope}`} values={model.attainment.spark} format={percent} baseline={100} />}
        />
        <Kpi
          label="Year over year"
          icon={<TrendUp size={16} />}
          value={percent(model.growth.growth, true)}
          note={`vs ${compact(model.growth.priorYear)} last year`}
          chart={<Spark {...selection} label={`Year-over-year revenue growth for ${model.scope}`} values={model.growth.spark} format={(value) => percent(value, true)} baseline={0} />}
        />
        <Kpi
          label="Needs attention"
          icon={<Flag size={16} />}
          value={model.attention.count}
          unit={`of ${model.attention.of}`}
          note={<AttentionNote attention={model.attention} />}
          chart={attentionStrip(model.attention.cells)}
        />
      </div>
      <TopMovers movers={model.growth.movers} />
    </div>
  )
}

function Kpi({ label, icon, value, unit, note, chart }: { label: string; icon: ReactNode; value: ReactNode; unit?: string; note: ReactNode; chart: ReactNode }) {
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
          {unit && <small className="font-sans text-sm font-normal tracking-normal text-muted">{unit}</small>}
        </strong>
        <p className="mt-1 text-xs text-pretty text-ink-2">{note}</p>
        <div className="mt-auto flex h-10 items-end pt-3">{chart}</div>
      </div>
    </Frame>
  )
}

function RevenueNote({ change }: { change: RevenueChange }) {
  switch (change.type) {
    case "previous":
      return (
        <>
          <Delta value={change.delta} format={(v) => compact(v, true)} /> vs {formatPeriod(change.period)}
        </>
      )
    case "first":
      return "First month in range"
    default:
      return change satisfies never
  }
}

function AttentionNote({ attention }: { attention: Attention }) {
  switch (attention.type) {
    case "products":
      return <>below forecast in {attention.market}</>
    case "snapshot":
      return (
        <>
          <span className="text-negative">{attention.offTrack} off track</span> · <span className="text-warning">{attention.atRisk} at risk</span>
        </>
      )
    case "plan":
      return <>below forecast in {formatPeriod(attention.period)}</>
    default:
      return attention satisfies never
  }
}
