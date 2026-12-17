/*
Alert validation, market matching and the lifecycle of an optimistic save.

A duplicate has the same scope, measure and direction as a saved rule, regardless of threshold or frequency.

    alertDraft
        |-- preview --> matchingMarkets --> markets across the threshold and total in scope
        +--> submit  --> duplicate error or optimistic save

While a save is pending, `visibleRules` includes the new rule. Failure withdraws it.
*/

export {
  type AlertScope,
  type AlertDraftInput,
  type AlertDraft,
  type AlertRule,
  type AlertSaveFailure,
  type AlertSubmit,
  MEASURE_IDS,
  MEASURES,
  formatThreshold,
  formatMatch,
  alertDraft,
  matchingMarkets,
  describeRule,
  isDuplicate,
  DUPLICATE_ALERT_MESSAGE,
  alertSaveMessage,
  submitStep,
  visibleRules,
}

import { z } from "zod"
import type { Failure } from "@lib/failure"
import type { Catalog, MarketSnapshot } from "@domain/catalog"
import { CURRENCY_SYMBOL, compact, dollars, exactPercent } from "@domain/format"
import { MARKET_IDS, REGION_IDS, isMarketId } from "@domain/ids"

const MEASURE_IDS = ["attainment", "growth", "gap"] as const
type Measure = (typeof MEASURE_IDS)[number]

type MeasureSpec = {
  label: string
  unit: "%" | typeof CURRENCY_SYMBOL
  min: number
  max: number
  start: number
}

const MEASURES: Record<Measure, MeasureSpec> = {
  attainment: {
    label: "Forecast attainment",
    unit: "%",
    min: 50,
    max: 150,
    start: 95,
  },
  growth: {
    label: "YoY growth",
    unit: "%",
    min: -100,
    max: 200,
    start: 0,
  },
  gap: {
    label: "Gap to forecast",
    unit: CURRENCY_SYMBOL,
    min: -2_000_000,
    max: 2_000_000,
    start: -50_000,
  },
}

const SCOPE_IDS = ["all", ...MARKET_IDS, ...REGION_IDS] as const
type AlertScope = (typeof SCOPE_IDS)[number]

const formatThreshold = (measure: Measure, n: number): string => {
  switch (measure) {
    case "attainment":
      return exactPercent(n)
    case "growth":
      return exactPercent(n, true)
    case "gap":
      return Math.abs(n) < 1_000_000 ? compact(n, true) : dollars(n, true)
    default:
      return measure satisfies never
  }
}

const thresholdInRange = (draft: { measure: Measure; threshold: number }, ctx: z.RefinementCtx): void => {
  const spec = MEASURES[draft.measure]
  if (draft.threshold < spec.min || draft.threshold > spec.max) {
    ctx.addIssue({
      code: "custom",
      path: ["threshold"],
      message: `Choose a value from ${formatThreshold(draft.measure, spec.min)} to ${formatThreshold(draft.measure, spec.max)}`,
    })
  }
  if (draft.measure === "gap" && !Number.isInteger(draft.threshold / 1000)) {
    ctx.addIssue({
      code: "custom",
      path: ["threshold"],
      message: "Use whole thousands of dollars",
    })
  }
}

const alertDraft = z
  .object({
    scope: z.enum(SCOPE_IDS, { error: "Choose a region or market" }),
    measure: z.enum(MEASURE_IDS),
    direction: z.enum(["below", "above"]),
    threshold: z
      .string()
      .trim()
      .min(1, { error: "Enter a threshold", abort: true })
      .regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/, { error: "Enter a number" })
      .pipe(z.coerce.number<string>({ error: "Enter a number" })),
    frequency: z.enum(["month-end", "weekly"]),
  })
  .superRefine(thresholdInRange)

type AlertDraftInput = z.input<typeof alertDraft>
type AlertDraft = z.output<typeof alertDraft>
type AlertRule = AlertDraft & { id: string }

type Condition = Pick<AlertDraft, "scope" | "measure" | "direction" | "threshold">

const marketsInScope = (scope: AlertScope, snapshots: readonly MarketSnapshot[]): readonly MarketSnapshot[] => {
  if (scope === "all") return snapshots
  return isMarketId(scope) ? snapshots.filter((market) => market.id === scope) : snapshots.filter((market) => market.regionId === scope)
}

const crosses = (rule: Pick<Condition, "direction" | "threshold">, value: number): boolean => {
  switch (rule.direction) {
    case "below":
      return value < rule.threshold
    case "above":
      return value > rule.threshold
    default:
      return rule.direction satisfies never
  }
}

const formatMatch = (rule: Omit<Condition, "scope">, market: MarketSnapshot): string => {
  if (rule.measure === "gap") return dollars(market.gap, true)
  const rounded = Number(market[rule.measure].toFixed(2))
  if (crosses(rule, rounded)) return formatThreshold(rule.measure, rounded)
  const bound = rule.direction === "below" ? "<" : ">"
  return `${bound} ${formatThreshold(rule.measure, rule.threshold)}`
}

const matchingMarkets = (rule: Condition, snapshots: readonly MarketSnapshot[]): { hits: MarketSnapshot[]; total: number } => {
  const markets = marketsInScope(rule.scope, snapshots)
  return { hits: markets.filter((market) => crosses(rule, market[rule.measure])), total: markets.length }
}

const scopeName = (scope: AlertScope, catalog: Catalog): string => {
  if (scope === "all") return "All markets"
  return isMarketId(scope) ? catalog.markets[scope].name : catalog.regions[scope].name
}

const describeRule = (rule: Condition, catalog: Catalog): string =>
  `${scopeName(rule.scope, catalog)} · ${MEASURES[rule.measure].label.toLowerCase()} ${rule.direction} ${formatThreshold(rule.measure, rule.threshold)}`

const isDuplicate = (saved: readonly AlertRule[], draft: Pick<AlertDraft, "scope" | "measure" | "direction">): boolean =>
  saved.some((rule) => rule.scope === draft.scope && rule.measure === draft.measure && rule.direction === draft.direction)

const DUPLICATE_ALERT_MESSAGE = "You already watch this measure and direction for this scope. Change one of them."

type AlertSaveFailure = Failure<"unavailable">

const alertSaveMessage = (failure: AlertSaveFailure): string => {
  switch (failure.type) {
    case "unavailable":
      return "Alerts are unavailable right now. Your rule was not saved; try again."
    default:
      return failure.type satisfies never
  }
}

type AlertSubmit =
  { status: "idle" } | { status: "submitting"; attempt: number; rule: AlertRule } | { status: "failed"; rule: AlertRule; failure: AlertSaveFailure } | { status: "saved"; rule: AlertRule }

type AlertSubmitEvent =
  { type: "submit"; attempt: number; rule: AlertRule } | { type: "succeeded"; attempt: number } | { type: "failed"; attempt: number; failure: AlertSaveFailure } | { type: "reset" }

const submitStep = (state: AlertSubmit, event: AlertSubmitEvent): AlertSubmit => {
  switch (event.type) {
    case "submit":
      return state.status === "submitting" ? state : { status: "submitting", attempt: event.attempt, rule: event.rule }
    case "succeeded":
    case "failed":
      if (state.status !== "submitting" || state.attempt !== event.attempt) return state
      return event.type === "succeeded" ? { status: "saved", rule: state.rule } : { status: "failed", rule: state.rule, failure: event.failure }
    case "reset":
      return { status: "idle" }
    default:
      return event satisfies never
  }
}

const visibleRules = (saved: readonly AlertRule[], submit: AlertSubmit): readonly AlertRule[] => {
  switch (submit.status) {
    case "submitting":
      return saved.some((rule) => rule.id === submit.rule.id) ? saved : [...saved, submit.rule]
    case "idle":
    case "failed":
    case "saved":
      return saved
    default:
      return submit satisfies never
  }
}
