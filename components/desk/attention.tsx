/*
The Attention feed filters the latest market snapshots and shows how many markets match each alert.
*/

export { Attention };

import type { InspectRecord } from "@desk/surface";
import { useState } from "react";
import { StatusMark } from "@desk/frame";
import { explainQuestion } from "@desk/questions";
import { type AlertRule, describeRule, matchingMarkets } from "@domain/alerts";
import {
  type AttentionMarket,
  type Catalog,
  type MarketSnapshot,
  attentionMarketsOf,
} from "@domain/catalog";
import {
  type Tone,
  compact,
  count,
  formatPeriod,
  percent,
  toneOf,
} from "@domain/format";
import { LATEST_PERIOD } from "@domain/ids";
import type { View } from "@domain/view";
import { AlertCircle, AlertTriangle, ArrowUpRight, BellRing } from "@ui/icons";
import { Toggle } from "@ui/toggle";
import { cn } from "@ui/utils";

const toneText: Record<Tone, string> = {
  positive: "text-positive",
  negative: "text-negative",
  neutral: "text-muted",
};

type Filter = "all" | AttentionMarket["status"];

const FILTERS = [
  "all",
  "off_track",
  "at_risk",
] as const satisfies readonly Filter[];
const filterLabel = (filter: Filter): string => {
  switch (filter) {
    case "all":
      return "All";
    case "off_track":
      return "Off track";
    case "at_risk":
      return "At risk";
    default:
      return filter satisfies never;
  }
};

const statusTile: Record<AttentionMarket["status"], typeof AlertCircle> = {
  at_risk: AlertTriangle,
  off_track: AlertCircle,
};

const matches = (n: number): string =>
  `${count(n)} ${n === 1 ? "match" : "matches"}`;

function Attention({
  catalog,
  snapshots,
  alerts,
  view,
  onSelect,
  onExplain,
  onInspect,
  onOpenAlerts,
}: {
  catalog: Catalog;
  snapshots: readonly MarketSnapshot[];
  alerts: readonly AlertRule[];
  view: View;
  onSelect(market: AttentionMarket): void;
  onExplain(question: string): void;
  onInspect: InspectRecord;
  onOpenAlerts(): void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const flagged = attentionMarketsOf(catalog, snapshots);
  const shown = flagged.filter(
    ({ market }) => filter === "all" || market.status === filter,
  );
  return (
    <div>
      {alerts.length > 0 && (
        <section aria-label="Your alerts" className="mb-4 grid gap-2">
          {alerts.map((rule) => (
            <button
              key={rule.id}
              type="button"
              onClick={onOpenAlerts}
              className="flex min-h-9 pointer-coarse:min-h-11 w-full items-center gap-2 rounded-control bg-surface-2 px-3 py-2 text-left text-xs shadow-ring transition-colors hover:bg-hover"
            >
              <BellRing size={14} aria-hidden className="text-ink-2" />
              <span className="min-w-0 flex-1">
                {describeRule(rule, catalog)}
              </span>
              <b className="flex-none font-semibold">
                {matches(matchingMarkets(rule, snapshots).length)}
              </b>
            </button>
          ))}
        </section>
      )}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-ink-2">
          <strong className="font-display text-base leading-none font-semibold text-ink">
            {flagged.length}
          </strong>{" "}
          markets need attention{" "}
          <span className="text-muted">· {formatPeriod(LATEST_PERIOD)}</span>
        </p>
        <Toggle
          label="Show"
          className="pointer-coarse:[&_button]:min-h-11"
          values={FILTERS}
          value={filter}
          onChange={setFilter}
          labelOf={filterLabel}
        />
      </div>
      {shown.length === 0 ? (
        <p className="py-4 text-ink-2">
          No market is {filterLabel(filter).toLowerCase()} in{" "}
          {formatPeriod(LATEST_PERIOD)}.
        </p>
      ) : (
        <ol>
          {shown.map(({ market, snapshot }) => (
            <FeedItem
              key={market.id}
              market={market}
              snapshot={snapshot}
              selected={
                view.place.type === "market" && view.place.id === market.id
              }
              onSelect={() => onSelect(market)}
              onExplain={onExplain}
              onInspect={onInspect}
            />
          ))}
        </ol>
      )}
    </div>
  );
}

function FeedItem({
  market,
  snapshot,
  selected,
  onSelect,
  onExplain,
  onInspect,
}: {
  market: AttentionMarket;
  snapshot: MarketSnapshot;
  selected: boolean;
  onSelect(): void;
  onExplain(question: string): void;
  onInspect: InspectRecord;
}) {
  const Icon = statusTile[market.status];
  const question = explainQuestion(market);
  const openRecord = (button: HTMLButtonElement) =>
    onInspect(
      {
        place: { type: "market", id: market.id },
        product: null,
        period: LATEST_PERIOD,
      },
      button,
    );
  return (
    <li className="flex gap-3 py-4 pointer-coarse:py-2 not-first:border-t not-first:border-dashed not-first:border-line-strong">
      <span
        aria-hidden="true"
        className={cn(
          "grid size-7 pointer-coarse:mt-2 flex-none place-items-center rounded-control",
          selected ? "bg-lime text-lime-ink" : "bg-surface shadow-ring",
        )}
      >
        <Icon
          size={16}
          className={
            selected
              ? undefined
              : market.status === "off_track"
                ? "text-negative"
                : "text-warning"
          }
        />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2 font-medium">
          <button
            type="button"
            aria-current={selected ? "true" : undefined}
            onClick={onSelect}
            className="text-left pointer-coarse:min-h-11 pointer-coarse:flex-1 pointer-coarse:rounded-chip underline decoration-transparent underline-offset-2 transition-colors hover:decoration-current"
          >
            {market.name}
          </button>
          <span className="font-display">{percent(snapshot.attainment)}</span>
        </div>
        <p className="mt-0.5 text-xs text-ink-2">
          <StatusMark status={market.status} /> ·{" "}
          <span className={toneText[toneOf(snapshot.gap)]}>
            {compact(snapshot.gap, true)}
          </span>{" "}
          vs forecast ·{" "}
          <span className={toneText[toneOf(snapshot.growth)]}>
            {percent(snapshot.growth, true)}
          </span>{" "}
          YoY
        </p>
        {market.anomaly && (
          <p className="mt-2 grid gap-0.5 rounded-control bg-surface-2 px-3 py-2 text-xs text-ink">
            <time
              dateTime={market.anomaly.period}
              className="font-medium text-muted"
            >
              {formatPeriod(market.anomaly.period)}
            </time>
            {market.anomaly.note}
          </p>
        )}
        <button
          type="button"
          aria-label={
            question
              ? undefined
              : `View record for ${market.name}, ${formatPeriod(LATEST_PERIOD)}`
          }
          onClick={(event) =>
            question ? onExplain(question) : openRecord(event.currentTarget)
          }
          className="mt-2 inline-flex items-center gap-1 rounded-chip pointer-coarse:mt-0 pointer-coarse:min-h-11 text-xs font-medium text-ink-2 transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {question ? "Explain" : "View record"}
          <ArrowUpRight size={14} aria-hidden />
        </button>
      </div>
    </li>
  );
}
