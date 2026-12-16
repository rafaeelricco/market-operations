import type { MarketSnapshot } from "@domain/catalog";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { failure } from "@lib/error";
import { catalog } from "@server/catalog";
import {
  alertDraft,
  describeRule,
  isDuplicate,
  marketsInScope,
  matchingMarkets,
  submitStep,
  visibleRules,
  type AlertDraftInput,
  type AlertRule,
  type AlertSubmit,
} from "@domain/alerts";
import { saveAlert } from "@desk/save-alert";

const draft = (patch: Partial<AlertDraftInput> = {}): AlertDraftInput => ({
  scope: "de",
  measure: "attainment",
  direction: "below",
  threshold: "95",
  frequency: "month-end",
  ...patch,
});

const thresholdErrors = (input: AlertDraftInput): string[] => {
  const parsed = alertDraft.safeParse(input);
  return parsed.success
    ? []
    : parsed.error.issues
        .filter((issue) => issue.path[0] === "threshold")
        .map((issue) => issue.message);
};

const rule = (patch: Partial<AlertRule> = {}): AlertRule => ({
  id: "r1",
  scope: "de",
  measure: "attainment",
  direction: "below",
  threshold: 95,
  frequency: "month-end",
  ...patch,
});

const snapshots: MarketSnapshot[] = [
  {
    id: "de",
    name: "Germany",
    regionId: "eu",
    attainment: 92,
    growth: 4,
    gap: -120_000,
  },
  {
    id: "fr",
    name: "France",
    regionId: "eu",
    attainment: 101,
    growth: -2,
    gap: 30_000,
  },
  {
    id: "us",
    name: "United States",
    regionId: "na",
    attainment: 90,
    growth: 8,
    gap: -400_000,
  },
];

describe("alertDraft", () => {
  test("parses the threshold string into a number", () => {
    const parsed = alertDraft.safeParse(draft({ threshold: " 97.5 " }));
    expect(parsed.success && parsed.data.threshold).toBe(97.5);
  });

  test("rejects 180 for attainment, on the threshold field", () => {
    expect(thresholdErrors(draft({ threshold: "180" }))).toEqual([
      "Choose a value from 50.0% to 150.0%",
    ]);
  });

  test("rejects an empty or non-numeric threshold", () => {
    expect(thresholdErrors(draft({ threshold: "  " }))).toEqual([
      "Enter a threshold",
    ]);
    expect(thresholdErrors(draft({ threshold: "abc" }))).toEqual([
      "Enter a number",
    ]);
  });

  test("gap must be whole thousands", () => {
    expect(
      thresholdErrors(draft({ measure: "gap", threshold: "-50500" })),
    ).toEqual(["Use whole thousands of dollars"]);
    expect(
      thresholdErrors(draft({ measure: "gap", threshold: "-50000" })),
    ).toEqual([]);
  });

  test("rejects an unknown scope", () => {
    const parsed = alertDraft.safeParse({ ...draft(), scope: "atlantis" });
    expect(parsed.success).toBe(false);
  });
});

test("scope membership is independent of threshold and direction", () => {
  expect(marketsInScope("all", snapshots)).toEqual(snapshots);
  expect(marketsInScope("eu", snapshots).map((m) => m.id)).toEqual([
    "de",
    "fr",
  ]);
  expect(marketsInScope("us", snapshots).map((m) => m.id)).toEqual(["us"]);
  expect(marketsInScope("latam", snapshots)).toEqual([]);
});

describe("matchingMarkets", () => {
  test("equality triggers neither a below nor an above alert", () => {
    for (const direction of ["below", "above"] as const)
      expect(
        matchingMarkets(rule({ threshold: 92, direction }), snapshots),
      ).toEqual([]);
  });

  test("filters a market scope by its measure and direction", () => {
    expect(matchingMarkets(rule(), snapshots).map((m) => m.id)).toEqual(["de"]);
  });

  test("a region scope covers its markets", () => {
    expect(
      matchingMarkets(
        rule({ scope: "eu", direction: "above", threshold: 90 }),
        snapshots,
      ).map((m) => m.id),
    ).toEqual(["de", "fr"]);
  });

  test("all covers every market", () => {
    expect(
      matchingMarkets(
        rule({ scope: "all", measure: "gap", threshold: 0 }),
        snapshots,
      ).map((m) => m.id),
    ).toEqual(["de", "us"]);
  });
});

test("describeRule names the scope, measure and threshold", () => {
  expect(describeRule(rule(), catalog)).toBe(
    "Germany · forecast attainment below 95.0%",
  );
  expect(
    describeRule(
      rule({ scope: "all", measure: "gap", threshold: -50_000 }),
      catalog,
    ),
  ).toBe("All markets · gap to forecast below −$50K");
});

test("isDuplicate compares scope, measure and direction", () => {
  const saved = [rule()];
  expect(
    isDuplicate(saved, rule({ id: "r2", threshold: 90, frequency: "weekly" })),
  ).toBe(true);
  expect(isDuplicate(saved, rule({ direction: "above" }))).toBe(false);
  expect(isDuplicate(saved, rule({ scope: "fr" }))).toBe(false);
  expect(isDuplicate([], rule())).toBe(false);
});

describe("submitStep", () => {
  const idle: AlertSubmit = { status: "idle" };
  const original = rule();
  const submitting = submitStep(idle, {
    type: "submit",
    attempt: 1,
    rule: original,
  });
  const success = { type: "succeeded", attempt: 1 } as const;
  const unavailable = {
    type: "failed",
    attempt: 1,
    failure: failure("unavailable"),
  } as const;

  test("only the active save can succeed", () => {
    expect(submitting).toEqual({
      status: "submitting",
      attempt: 1,
      rule: original,
    });
    expect(submitStep(submitting, success)).toEqual({
      status: "saved",
      rule: original,
    });
  });

  test("a retry keeps the same rule but rejects both outcomes of the first attempt", () => {
    const failed = submitStep(submitting, unavailable);
    expect(failed).toEqual({
      status: "failed",
      rule: original,
      failure: unavailable.failure,
    });
    const retry = submitStep(failed, {
      type: "submit",
      attempt: 2,
      rule: original,
    });
    expect(submitStep(retry, success)).toBe(retry);
    expect(submitStep(retry, unavailable)).toBe(retry);
    expect(submitStep(retry, { type: "succeeded", attempt: 2 })).toEqual({
      status: "saved",
      rule: original,
    });
  });

  test("a second submit leaves the first attempt pending", () => {
    expect(
      submitStep(submitting, {
        type: "submit",
        attempt: 2,
        rule: rule({ id: "r2" }),
      }),
    ).toBe(submitting);
  });

  test("ignores late results after success, failure and reset", () => {
    const reset = submitStep(submitting, { type: "reset" });
    expect(reset).toEqual(idle);
    for (const state of [
      reset,
      submitStep(submitting, success),
      submitStep(submitting, unavailable),
    ]) {
      expect(submitStep(state, success)).toBe(state);
      expect(submitStep(state, unavailable)).toBe(state);
    }
  });
});

describe("visibleRules", () => {
  const saved = [rule()];
  const pending = rule({ id: "r2", scope: "fr" });

  test("idle, saved and failed show the saved list", () => {
    expect(visibleRules(saved, { status: "idle" })).toEqual(saved);
    expect(
      visibleRules([...saved, pending], { status: "saved", rule: pending }),
    ).toEqual([...saved, pending]);
    expect(
      visibleRules(saved, {
        status: "failed",
        rule: pending,
        failure: failure("unavailable"),
      }),
    ).toEqual(saved);
  });

  test("submitting appends the rule optimistically, once", () => {
    expect(
      visibleRules(saved, { status: "submitting", attempt: 1, rule: pending }),
    ).toEqual([...saved, pending]);
    expect(
      visibleRules([...saved, pending], {
        status: "submitting",
        attempt: 1,
        rule: pending,
      }),
    ).toEqual([...saved, pending]);
  });
});

describe("saveAlert", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test.each([false, true])(
    "only the active fork settles after 450 ms (fail=%s)",
    async (fail) => {
      const original = rule();
      const save = saveAlert(original, { fail });
      const cancelled = vi.fn();
      const rejected = vi.fn();
      const resolved = vi.fn();
      expect(vi.getTimerCount()).toBe(0);

      const cancel = save.fork(cancelled, cancelled);
      save.fork(rejected, resolved);
      await vi.advanceTimersByTimeAsync(449);
      expect(rejected).not.toHaveBeenCalled();
      expect(resolved).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(2);
      cancel();
      expect(vi.getTimerCount()).toBe(1);

      await vi.advanceTimersByTimeAsync(1);
      expect(cancelled).not.toHaveBeenCalled();
      expect(rejected.mock.calls).toEqual(
        fail ? [[failure("unavailable")]] : [],
      );
      expect(resolved.mock.calls).toEqual(fail ? [] : [[original]]);
      expect(vi.getTimerCount()).toBe(0);
    },
  );
});
