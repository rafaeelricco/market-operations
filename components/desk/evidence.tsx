/*
The sales record for the selected scope and a bridge showing each product's contribution to the monthly change.

The record also supplies the analyst's exact figures. The bridge compares all products in the selected place,
even when the record covers a single product. The first month has no previous month to compare.
*/

"use client";

export { RecordFrame, BridgeFrame };

import type { ReactNode } from "react";
import { Frame, StatusMark } from "@desk/frame";
import { useView } from "@desk/use-view";
import { Database } from "@ui/icons";
import type {
  BridgeModel,
  BridgeStep,
  BridgeTotal,
  RecordModel,
} from "@server/analysis";
import {
  count,
  dollars,
  formatPeriod,
  formatPeriodTick,
  percent,
  toneOf,
  type Tone,
} from "@domain/format";
import { cn } from "@ui/utils";

const TONE_TEXT: Record<Tone, string> = {
  positive: "text-positive",
  negative: "text-negative",
  neutral: "text-ink",
};
const TONE_BAR: Record<Tone, string> = {
  positive: "bg-positive",
  negative: "bg-negative",
  neutral: "bg-line-strong",
};

function RecordFrame({
  model,
  source = true,
  title,
}: {
  model: RecordModel;
  source?: boolean;
  title?: string;
}) {
  return (
    <Frame
      title={title ?? (source ? "Sales record" : "Figures")}
      icon={source ? <Database size={16} aria-hidden /> : undefined}
      tools={
        source ? (
          <span className="mr-2 inline-flex h-6 items-center rounded-chip bg-recessed px-2 text-xs font-medium text-ink-2">
            Source data
          </span>
        ) : undefined
      }
      flush
    >
      <dl className="grid grid-cols-2 gap-y-3 px-0 pt-3 pb-2 @lg:grid-cols-3 @4xl:grid-cols-6">
        <Figure term="Actual">{dollars(model.actual)}</Figure>
        <Figure term="Forecast">{dollars(model.forecast)}</Figure>
        <Figure term="Gap to forecast" tone={toneOf(model.gap)}>
          {dollars(model.gap, true)}
        </Figure>
        <Figure term="Prior year">{dollars(model.priorYear)}</Figure>
        <Figure term="Units">{count(model.units)}</Figure>
        {model.previous ? (
          <Figure
            term={`vs ${formatPeriod(model.previous.period)}`}
            tone={toneOf(model.previous.change)}
          >
            {dollars(model.previous.change, true)}
            <small className="block font-sans text-xs font-medium tracking-normal opacity-90">
              {percent(model.previous.changePct, true)}
            </small>
          </Figure>
        ) : (
          <Figure term="vs previous month">
            <span aria-hidden>—</span>
            <span className="sr-only">No earlier month in the data</span>
          </Figure>
        )}
      </dl>
      {source && (
        <div className="mx-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-2 pb-1 text-xs text-ink-2">
          <span>
            Year over year <strong>{percent(model.growth, true)}</strong>
          </span>
          <span>
            Forecast attainment <strong>{percent(model.attainment)}</strong>
          </span>
          {model.status && (
            <span className="inline-flex gap-1.5">
              Snapshot <StatusMark status={model.status} />
            </span>
          )}
        </div>
      )}
      {source && (
        <p className="mx-3 mt-1 mb-2 border-t border-dashed border-line-strong pt-3 text-xs text-muted">
          {model.scopeName} · {formatPeriod(model.period)} · {count(model.rows)}{" "}
          market-product {model.rows === 1 ? "row" : "rows"}, summed before
          ratios
        </p>
      )}
    </Frame>
  );
}

function Figure({
  term,
  tone = "neutral",
  children,
}: {
  term: string;
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "min-w-0 px-3 py-0.5",
        "@max-lg:even:border-l @lg:@max-4xl:[&:not(:nth-child(3n+1))]:border-l @4xl:not-first:border-l",
      )}
    >
      <dt className="text-xs text-muted">{term}</dt>
      <dd
        className={cn(
          "mt-1 font-display text-xl/tight font-medium tracking-tight whitespace-nowrap @max-[21rem]:text-lg/tight",
          TONE_TEXT[tone],
        )}
      >
        {children}
      </dd>
    </div>
  );
}

function BridgeFrame({ model }: { model: BridgeModel }) {
  switch (model.type) {
    case "first":
      return (
        <Frame title="Change by product">
          <p className="text-muted">
            No previous month to compare: the data starts in{" "}
            {formatPeriod(model.period)}. Pick a later month.
          </p>
        </Frame>
      );
    case "bridge":
      return <Bridge model={model} />;
    default:
      return model satisfies never;
  }
}

function Bridge({
  model,
}: {
  model: Extract<BridgeModel, { type: "bridge" }>;
}) {
  const { update } = useView();
  const { start, end } = model;
  return (
    <Frame
      title="Change by product"
      tools={
        <span className="pr-3 text-xs text-muted">
          {formatPeriodTick(start.period, true)} →{" "}
          {formatPeriodTick(end.period, true)}
        </span>
      }
    >
      <div
        role="group"
        aria-label={`Revenue bridge for ${model.scopeName} from ${formatPeriod(start.period)} to ${formatPeriod(end.period)}`}
        className="grid gap-0.5"
      >
        <TotalRow total={start} picked={false} />
        {model.steps.map((step, i) => (
          <StepRow
            key={step.id}
            step={step}
            last={i === model.steps.length - 1}
            pressed={model.product === step.id}
            onToggle={() =>
              update({ product: model.product === step.id ? null : step.id })
            }
          />
        ))}
        <TotalRow total={end} picked />
      </div>
      <p className="mt-2 text-xs text-muted">{model.caption}</p>
    </Frame>
  );
}

const ROW =
  "flex h-8 w-full items-center gap-3 rounded-control px-2 text-left text-xs";

function TotalRow({ total, picked }: { total: BridgeTotal; picked: boolean }) {
  return (
    <div className={ROW}>
      <span className="w-21 flex-none truncate font-medium text-ink">
        {formatPeriod(total.period)}
      </span>
      <span className="relative h-3.5 flex-1">
        <i
          className={cn(
            "absolute inset-y-0 left-0 rounded-xs",
            picked ? "bg-action" : "bg-bar",
          )}
          style={{ width: `${total.width}%` }}
        >
          <i
            aria-hidden="true"
            className="absolute -inset-y-0.5 left-2.5 w-0.75 -skew-x-24 bg-surface"
          />
        </i>
      </span>
      <span className="w-24 flex-none text-right font-medium whitespace-nowrap">
        {dollars(total.value)}
      </span>
    </div>
  );
}

function StepRow({
  step,
  last,
  pressed,
  onToggle,
}: {
  step: BridgeStep;
  last: boolean;
  pressed: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={`${step.name}, ${dollars(step.delta, true)}. ${pressed ? "Clear product filter" : "Show this product"}`}
      onClick={onToggle}
      className={cn(
        ROW,
        "transition-colors",
        pressed ? "bg-lime-soft" : "hover:bg-hover",
      )}
    >
      <span className="w-21 flex-none truncate text-ink-2">{step.name}</span>
      <span className="relative h-3.5 flex-1">
        <i
          className={cn(
            "absolute inset-y-0 rounded-xs",
            TONE_BAR[toneOf(step.delta)],
          )}
          style={{ left: `${step.left}%`, width: `${step.width}%` }}
        />
        {!last && (
          <b
            aria-hidden="true"
            className="absolute top-3.5 h-5 w-0 border-l border-dashed border-line-strong"
            style={{ left: `${step.connector}%` }}
          />
        )}
      </span>
      <span className="w-24 flex-none text-right font-medium whitespace-nowrap text-ink">
        {dollars(step.delta, true)}
      </span>
    </button>
  );
}
