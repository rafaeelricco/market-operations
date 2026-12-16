/*
The alert dialog previews a draft and manages one optimistic save at a time.

The form retains the draft while `visibleRules` combines saved rules with the pending rule.

    save
        |-- 1. isDuplicate  --> scope error for an existing rule
        +--> 2. startAlertSave --> saveAlert --> onSaved

An unavailable save withdraws the pending row. Retry reuses the failed rule. Unmount cancels the save.
*/

"use client";

export { AlertSheet };

import { ScrollArea } from "@ui/scroll-area";
import { useId, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, BellRing, Check, Refresh, X } from "@ui/icons";
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "@ui/native-select";
import {
  DUPLICATE_ALERT_MESSAGE,
  MEASURE_IDS,
  MEASURES,
  alertDraft,
  alertSaveMessage,
  describeRule,
  formatThreshold,
  isDuplicate,
  matchingMarkets,
  marketsInScope,
  visibleRules,
  type AlertDraft,
  type AlertDraftInput,
  type AlertRule,
  type AlertScope,
} from "@domain/alerts";
import { useAlertSave } from "@desk/use-alert-save";
import type { Catalog, MarketSnapshot } from "@domain/catalog";
import { formatPeriodLong } from "@domain/format";
import { LATEST_PERIOD } from "@domain/ids";
import type { Place } from "@domain/view";
import { useDialog } from "@ui/use-dialog";
import { cn } from "@ui/utils";

const scopeOf = (place: Place): AlertScope => {
  switch (place.type) {
    case "portfolio":
      return "all";
    case "market":
    case "region":
      return place.id;
    default:
      return place satisfies never;
  }
};

const plural = (n: number, one: string, many: string): string =>
  n === 1 ? one : many;

const DIRECTIONS = [
  { value: "below", label: "Falls below" },
  { value: "above", label: "Rises above" },
] as const;

const FREQUENCIES = [
  { value: "month-end", label: "At month-end close" },
  { value: "weekly", label: "Weekly digest" },
] as const;

const frequencyLabel = (frequency: AlertRule["frequency"]): string =>
  frequency === "weekly" ? "Weekly digest" : "At month-end";

const legendClass = "mb-2 p-0 text-xs font-medium text-ink-2";
const labelClass = "text-xs font-medium text-ink-2";
const errorClass = "text-xs text-negative";
const hintClass = "text-xs text-muted";
const buttonClass =
  "inline-flex h-8 items-center justify-center gap-2 rounded-control px-3 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";
const textButtonClass =
  "inline-flex h-7 flex-none items-center gap-1.5 rounded-chip px-2 text-xs font-medium text-ink-2 hover:bg-hover hover:text-ink disabled:opacity-50";

function Choice({ children }: { children: ReactNode }) {
  return (
    <label
      className={cn(
        "inline-flex h-8 cursor-pointer items-center gap-2 rounded-control px-3 text-[13px] text-ink inset-ring inset-ring-line-strong transition-[background-color,box-shadow] duration-150 ease-desk",
        "has-checked:bg-selected has-checked:inset-ring-[1.5px] has-checked:inset-ring-ink",
        "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink",
        "[&_input]:m-0 [&_input]:accent-action",
      )}
    >
      {children}
    </label>
  );
}

function revealNotice(node: HTMLElement | null): void {
  node?.scrollIntoView?.({ block: "nearest", behavior: "instant" });
}

function AlertSheet({
  catalog,
  snapshots,
  place,
  saved,
  onSaved,
  onRemoved,
  failSaves,
  onClose,
}: {
  catalog: Catalog;
  snapshots: MarketSnapshot[];
  place: Place;
  saved: AlertRule[];
  onSaved(rule: AlertRule): void;
  onRemoved(id: string): void;
  failSaves: boolean;
  onClose(): void;
}) {
  const dialog = useDialog();
  const id = useId();
  const {
    submit,
    simulateFailure,
    setSimulateFailure,
    startAlertSave,
    dismissSavedNotice,
  } = useAlertSave(failSaves, onSaved);

  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm<AlertDraftInput, unknown, AlertDraft>({
    resolver: zodResolver(alertDraft),
    defaultValues: {
      scope: scopeOf(place),
      measure: "attainment",
      direction: "below",
      threshold: String(MEASURES.attainment.start),
      frequency: "month-end",
    },
    mode: "onTouched",
  });

  const draft = useWatch({ control });
  const preview = alertDraft.safeParse(draft);
  const measure = draft.measure ?? "attainment";
  const spec = MEASURES[measure];
  const busy = submit.status === "submitting";

  function save(parsed: AlertDraft) {
    if (busy) return;
    if (isDuplicate(saved, parsed)) {
      setError(
        "scope",
        {
          type: "duplicate",
          message: DUPLICATE_ALERT_MESSAGE,
        },
        { shouldFocus: true },
      );
      return;
    }
    startAlertSave({ ...parsed, id: crypto.randomUUID() });
  }

  function removeAlert(id: string) {
    dismissSavedNotice(id);
    onRemoved(id);
  }

  const rules = visibleRules(saved, submit);
  const errorId = (field: string) => `${id}-${field}-error`;
  const scopeError = errors.scope?.message;
  const thresholdError = errors.threshold?.message;
  const titleId = `${id}-title`;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className={cn(
        "m-auto max-h-[calc(100%-32px)] w-[min(540px,calc(100%-24px))] max-w-none overflow-visible border-0 bg-transparent p-0 text-ink",
        "desk-overlay backdrop:bg-ink/28 open:transition-[opacity,translate,scale] open:duration-240 open:ease-desk",
        "starting:open:translate-y-2 starting:open:scale-[0.985] starting:open:opacity-0 motion-reduce:transition-none",
      )}
    >
      <div className="flex max-h-[calc(100dvh-32px)] flex-col rounded-frame bg-surface-2 shadow-floating">
        <header className="flex min-h-11 items-center gap-2 py-1 pr-1 pl-4">
          <h2
            id={titleId}
            className="flex flex-1 items-center gap-2 text-sm font-medium [&_svg]:text-ink-2"
          >
            <BellRing size={16} aria-hidden="true" />
            Market alerts
          </h2>
          <button
            type="button"
            aria-label="Close alerts"
            disabled={busy}
            onClick={onClose}
            className="inline-flex size-8 items-center justify-center rounded-control text-ink-2 hover:bg-hover hover:text-ink disabled:opacity-50"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <ScrollArea
          className="mx-1 mb-1 rounded-inset bg-surface shadow-ring"
          viewportClassName="scroll-p-4"
          contentClassName="@container/alert p-4"
          viewportProps={{ "aria-label": "Alert rules and settings" }}
        >
          {rules.length > 0 && (
            <ul aria-label="Active alerts" className="mb-4 grid gap-2">
              {rules.map((rule) => {
                const saving =
                  submit.status === "submitting" && submit.rule.id === rule.id;
                const hits = matchingMarkets(rule, snapshots).length;
                const description = describeRule(rule, catalog);
                return (
                  <li
                    key={rule.id}
                    ref={saving ? revealNotice : undefined}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-control bg-surface-2 px-3 py-2 text-[13px] inset-ring inset-ring-line",
                      saving && "text-ink-2",
                    )}
                  >
                    <span className="min-w-0">
                      {description}
                      <small className="block text-xs text-muted">
                        {frequencyLabel(rule.frequency)} · {hits}{" "}
                        {plural(hits, "market matches", "markets match")} now
                      </small>
                    </span>
                    {saving ? (
                      <span className="flex-none text-xs text-muted">
                        Saving…
                      </span>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Remove ${description}`}
                        onClick={() => removeAlert(rule.id)}
                        className={textButtonClass}
                      >
                        Remove
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {submit.status === "failed" && (
            <div
              ref={revealNotice}
              role="alert"
              className="mb-4 flex items-center gap-2 rounded-control bg-negative-bg p-3 text-[13px] text-ink"
            >
              <AlertTriangle
                size={16}
                aria-hidden="true"
                className="flex-none text-negative"
              />
              <p className="flex-1">
                {alertSaveMessage(submit.failure)} “
                {describeRule(submit.rule, catalog)}” was removed from your
                alerts.
              </p>
              <button
                type="button"
                onClick={() => startAlertSave(submit.rule)}
                className={textButtonClass}
              >
                <Refresh size={14} aria-hidden="true" />
                Retry
              </button>
            </div>
          )}
          <div role="status">
            {submit.status === "submitting" && (
              <span className="sr-only">
                Saving… {describeRule(submit.rule, catalog)}.
              </span>
            )}
            {submit.status === "saved" && (
              <p
                ref={revealNotice}
                className="mb-4 flex items-center gap-2 rounded-control bg-positive-bg p-3 text-[13px] text-ink"
              >
                <Check
                  size={16}
                  aria-hidden="true"
                  className="flex-none text-positive"
                />
                Saved. {describeRule(submit.rule, catalog)}.
              </p>
            )}
          </div>

          <form
            noValidate
            aria-busy={busy}
            onSubmit={(event) => void handleSubmit(save)(event)}
            className="grid gap-4"
          >
            <fieldset
              disabled={busy}
              className="m-0 grid min-w-0 gap-4 border-0 p-0"
            >
              <div className="grid gap-2">
                <label htmlFor={`${id}-scope`} className={labelClass}>
                  Scope
                </label>
                <NativeSelect
                  id={`${id}-scope`}
                  className="h-9 w-full"
                  aria-invalid={scopeError !== undefined}
                  aria-describedby={
                    scopeError === undefined ? undefined : errorId("scope")
                  }
                  {...register("scope")}
                >
                  <NativeSelectOption value="all">
                    All markets
                  </NativeSelectOption>
                  <NativeSelectOptGroup label="Regions">
                    {Object.values(catalog.regions).map((region) => (
                      <NativeSelectOption key={region.id} value={region.id}>
                        {region.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelectOptGroup>
                  <NativeSelectOptGroup label="Markets">
                    {Object.values(catalog.markets).map((market) => (
                      <NativeSelectOption key={market.id} value={market.id}>
                        {market.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelectOptGroup>
                </NativeSelect>
                {scopeError !== undefined && (
                  <p id={errorId("scope")} className={errorClass}>
                    {scopeError}
                  </p>
                )}
              </div>

              <fieldset className="m-0 min-w-0 border-0 p-0">
                <legend className={legendClass}>Measure</legend>
                <div className="flex flex-wrap gap-2">
                  {MEASURE_IDS.map((m) => (
                    <Choice key={m}>
                      <input
                        type="radio"
                        value={m}
                        {...register("measure", {
                          onChange: () =>
                            setValue("threshold", String(MEASURES[m].start), {
                              shouldValidate: true,
                            }),
                        })}
                      />
                      {MEASURES[m].label}
                    </Choice>
                  ))}
                </div>
              </fieldset>

              <div className="grid grid-cols-1 gap-3 @min-[440px]/alert:grid-cols-[minmax(0,1fr)_172px]">
                <fieldset className="m-0 min-w-0 border-0 p-0">
                  <legend className={legendClass}>Condition</legend>
                  <div className="flex flex-wrap gap-2">
                    {DIRECTIONS.map((d) => (
                      <Choice key={d.value}>
                        <input
                          type="radio"
                          value={d.value}
                          {...register("direction")}
                        />
                        {d.label}
                      </Choice>
                    ))}
                  </div>
                </fieldset>
                <div className="grid content-start gap-2">
                  <label htmlFor={`${id}-threshold`} className={labelClass}>
                    Threshold
                  </label>
                  <span className="relative block">
                    <input
                      id={`${id}-threshold`}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      aria-invalid={thresholdError !== undefined}
                      aria-describedby={
                        thresholdError === undefined
                          ? `${id}-range`
                          : errorId("threshold")
                      }
                      {...register("threshold")}
                      className="h-9 w-full rounded-control bg-surface pr-7 pl-3 text-[13px] text-ink tabular-nums inset-ring inset-ring-line-strong outline-none focus-visible:inset-ring-[1.5px] focus-visible:inset-ring-ink aria-invalid:inset-ring-[1.5px] aria-invalid:inset-ring-negative"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted"
                    >
                      {spec.unit}
                    </span>
                  </span>
                  {thresholdError === undefined ? (
                    <p id={`${id}-range`} className={hintClass}>
                      {formatThreshold(measure, spec.min)} to{" "}
                      {formatThreshold(measure, spec.max)}
                    </p>
                  ) : (
                    <p id={errorId("threshold")} className={errorClass}>
                      {thresholdError}
                    </p>
                  )}
                </div>
              </div>

              <fieldset className="m-0 min-w-0 border-0 p-0">
                <legend className={legendClass}>Check</legend>
                <div className="flex flex-wrap gap-2">
                  {FREQUENCIES.map((f) => (
                    <Choice key={f.value}>
                      <input
                        type="radio"
                        value={f.value}
                        {...register("frequency")}
                      />
                      {f.label}
                    </Choice>
                  ))}
                </div>
              </fieldset>
            </fieldset>

            <div
              aria-live="polite"
              className="rounded-inset bg-surface-2 p-3 text-[13px] text-ink-2"
            >
              {preview.success ? (
                <Preview rule={preview.data} snapshots={snapshots} />
              ) : (
                <p>Complete the rule to preview matching markets.</p>
              )}
            </div>

            <footer className="flex flex-wrap items-center gap-2">
              <label className="mr-auto inline-flex cursor-pointer @max-[360px]/alert:w-full items-center gap-2 text-xs text-muted [&_input]:m-0 [&_input]:accent-action">
                <input
                  type="checkbox"
                  checked={simulateFailure}
                  disabled={busy}
                  onChange={(event) => setSimulateFailure(event.target.checked)}
                />
                Simulate a failed save
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className={cn(
                  buttonClass,
                  "bg-surface text-ink inset-ring inset-ring-line-strong hover:bg-surface-2",
                )}
              >
                Done
              </button>
              <button
                type="submit"
                disabled={busy}
                className={cn(
                  buttonClass,
                  "bg-action text-white hover:bg-graphite",
                )}
              >
                {busy ? "Saving…" : "Save alert"}
              </button>
            </footer>
          </form>
          <p className={cn(hintClass, "mt-3")}>
            Alerts live in this session only. No notifications are sent.
          </p>
        </ScrollArea>
      </div>
    </dialog>
  );
}

function Preview({
  rule,
  snapshots,
}: {
  rule: AlertDraft;
  snapshots: readonly MarketSnapshot[];
}) {
  const hits = matchingMarkets(rule, snapshots);
  const total = marketsInScope(rule.scope, snapshots).length;
  return (
    <>
      <p>
        <strong className="font-display text-[15px] leading-none font-semibold text-ink">
          {hits.length}
        </strong>{" "}
        of {total} {plural(total, "market", "markets")} would trigger in{" "}
        {formatPeriodLong(LATEST_PERIOD)}
      </p>
      {hits.length > 0 && (
        <ul
          aria-label="Markets that would trigger"
          className="mt-2.5 flex flex-wrap gap-2"
        >
          {hits.map((market) => (
            <li
              key={market.id}
              className="inline-flex h-6 items-center gap-2 rounded-chip bg-surface px-2 text-xs text-ink inset-ring inset-ring-line"
            >
              {market.name}
              <b className="font-semibold tabular-nums">
                {formatThreshold(rule.measure, market[rule.measure])}
              </b>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
