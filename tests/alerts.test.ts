import type { MarketSnapshot } from "@domain/catalog"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { failure } from "@lib/error"
import { catalog } from "@server/catalog"
import { alertDraft, describeRule, formatMatch, isDuplicate, marketsInScope, matchingMarkets, submitStep, visibleRules, type AlertDraftInput, type AlertRule, type AlertSubmit } from "@domain/alerts"
import { saveAlert } from "@desk/save-alert"

const draft: AlertDraftInput = {
  scope: "de",
  measure: "attainment",
  direction: "below",
  threshold: "95",
  frequency: "month-end",
}

const rule: AlertRule = { ...draft, id: "r1", threshold: 95 }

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
]

describe("alertDraft", () => {
  test("trims the threshold and converts it to a number", () => {
    expect(alertDraft.parse({ ...draft, threshold: " 97.5 " }).threshold).toBe(97.5)
  })

  test.each([
    {
      measure: "attainment",
      threshold: "180",
      error: "Choose a value from 50.0% to 150.0%",
    },
    { measure: "attainment", threshold: "  ", error: "Enter a threshold" },
    { measure: "attainment", threshold: "abc", error: "Enter a number" },
    { measure: "attainment", threshold: "0x60", error: "Enter a number" },
    { measure: "attainment", threshold: "0b1100000", error: "Enter a number" },
    {
      measure: "gap",
      threshold: "-50500",
      error: "Use whole thousands of dollars",
    },
  ])("rejects $measure threshold '$threshold' with '$error'", ({ measure, threshold, error }) => {
    const result = alertDraft.safeParse({ ...draft, measure, threshold })
    expect(result.error?.issues).toMatchObject([{ path: ["threshold"], message: error }])
  })

  test("accepts a gap in whole thousands of dollars", () => {
    const gap = alertDraft.parse({
      ...draft,
      measure: "gap",
      threshold: "-50000",
    })
    expect(gap.threshold).toBe(-50_000)
  })

  test("rejects an unknown scope", () => {
    const parsed = alertDraft.safeParse({ ...draft, scope: "atlantis" })
    expect(parsed.success).toBe(false)
  })
})

test("scope membership is independent of threshold and direction", () => {
  expect(marketsInScope("all", snapshots)).toEqual(snapshots)
  expect(marketsInScope("eu", snapshots).map((m) => m.id)).toEqual(["de", "fr"])
  expect(marketsInScope("us", snapshots).map((m) => m.id)).toEqual(["us"])
  expect(marketsInScope("latam", snapshots)).toEqual([])
})

describe("matchingMarkets", () => {
  test.each(["below", "above"] as const)("a value equal to the threshold never triggers a %s alert", (direction) => {
    const condition = { ...rule, threshold: 92, direction }
    expect(matchingMarkets(condition, snapshots)).toEqual([])
  })

  test("a market alert checks just that market", () => {
    expect(matchingMarkets(rule, snapshots).map((market) => market.id)).toEqual(["de"])
  })

  test("both European markets exceed 90% attainment", () => {
    const europe: AlertRule = {
      ...rule,
      scope: "eu",
      direction: "above",
      threshold: 90,
    }
    expect(matchingMarkets(europe, snapshots).map((market) => market.id)).toEqual(["de", "fr"])
  })

  test("a portfolio alert finds every market with a negative gap", () => {
    const portfolio: AlertRule = {
      ...rule,
      scope: "all",
      measure: "gap",
      threshold: 0,
    }
    expect(matchingMarkets(portfolio, snapshots).map((market) => market.id)).toEqual(["de", "us"])
  })
})

test("describeRule names the scope, measure and threshold", () => {
  const portfolio: AlertRule = {
    ...rule,
    scope: "all",
    measure: "gap",
    threshold: -50_000,
  }
  expect(describeRule(rule, catalog)).toBe("Germany · forecast attainment below 95.0%")
  expect(describeRule(portfolio, catalog)).toBe("All markets · gap to forecast below −$50K")
})

test.each([
  ["attainment", "92.24", "92.24%"],
  ["growth", "0.0035", "+0.0035%"],
  ["growth", "-0.012", "−0.012%"],
  ["gap", "1001000", "+$1,001,000"],
  ["gap", "-1001000", "−$1,001,000"],
] as const)("%s rules preserve the configured threshold %s", (measure, threshold, label) => {
  const parsed = alertDraft.parse({ ...draft, measure, threshold })
  expect(describeRule(parsed, catalog)).toContain(`below ${label}`)
})

test("the preview shows a strict bound when rounding would imply equality", () => {
  const market: MarketSnapshot = { id: "de", name: "Germany", regionId: "eu", attainment: 92.2395, growth: -1.996, gap: -141_058 }
  expect(formatMatch({ measure: "attainment", direction: "below", threshold: 92.24 }, market)).toBe("< 92.24%")
  expect(formatMatch({ measure: "growth", direction: "above", threshold: -2 }, market)).toBe("> −2.0%")
  expect(formatMatch({ measure: "gap", direction: "below", threshold: -141_000 }, market)).toBe("−$141,058")
})

test("only scope, measure and direction identify a duplicate", () => {
  const saved = [rule]
  const edited: AlertRule = {
    ...rule,
    id: "r2",
    threshold: 90,
    frequency: "weekly",
  }
  expect(isDuplicate(saved, edited)).toBe(true)
  expect(isDuplicate(saved, { ...rule, direction: "above" })).toBe(false)
  expect(isDuplicate(saved, { ...rule, scope: "fr" })).toBe(false)
  expect(isDuplicate(saved, { ...rule, measure: "growth" })).toBe(false)
  expect(isDuplicate([], rule)).toBe(false)
})

describe("submitStep", () => {
  const idle: AlertSubmit = { status: "idle" }
  const submitting = submitStep(idle, {
    type: "submit",
    attempt: 1,
    rule,
  })
  const success = { type: "succeeded", attempt: 1 } as const
  const unavailable = {
    type: "failed",
    attempt: 1,
    failure: failure("unavailable"),
  } as const

  test("only the active save can succeed", () => {
    expect(submitting).toEqual({
      status: "submitting",
      attempt: 1,
      rule,
    })
    expect(submitStep(submitting, success)).toEqual({
      status: "saved",
      rule,
    })
  })

  test("a retry keeps the same rule but rejects both outcomes of the first attempt", () => {
    const failed = submitStep(submitting, unavailable)
    expect(failed).toEqual({
      status: "failed",
      rule,
      failure: unavailable.failure,
    })
    const retry = submitStep(failed, {
      type: "submit",
      attempt: 2,
      rule,
    })
    expect(submitStep(retry, success)).toBe(retry)
    expect(submitStep(retry, unavailable)).toBe(retry)
    expect(submitStep(retry, { type: "succeeded", attempt: 2 })).toEqual({
      status: "saved",
      rule,
    })
  })

  test("a second submit leaves the first attempt pending", () => {
    expect(
      submitStep(submitting, {
        type: "submit",
        attempt: 2,
        rule: { ...rule, id: "r2" },
      })
    ).toBe(submitting)
  })

  test("reset discards a pending save", () => {
    expect(submitStep(submitting, { type: "reset" })).toEqual(idle)
  })

  test.each([success, unavailable, { type: "reset" } as const])("ignores late results after $type", (event) => {
    const state = submitStep(submitting, event)
    expect(submitStep(state, success)).toBe(state)
    expect(submitStep(state, unavailable)).toBe(state)
  })
})

describe("visibleRules", () => {
  const saved = [rule]
  const pending: AlertRule = { ...rule, id: "r2", scope: "fr" }

  test("idle, saved and failed show the saved list", () => {
    expect(visibleRules(saved, { status: "idle" })).toEqual(saved)
    expect(visibleRules([...saved, pending], { status: "saved", rule: pending })).toEqual([...saved, pending])
    expect(
      visibleRules(saved, {
        status: "failed",
        rule: pending,
        failure: failure("unavailable"),
      })
    ).toEqual(saved)
  })

  test("submitting appends the rule optimistically, once", () => {
    expect(visibleRules(saved, { status: "submitting", attempt: 1, rule: pending })).toEqual([...saved, pending])
    expect(
      visibleRules([...saved, pending], {
        status: "submitting",
        attempt: 1,
        rule: pending,
      })
    ).toEqual([...saved, pending])
  })
})

describe("saveAlert", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test.each([false, true])("only the active fork settles after 450 ms (fail=%s)", async (fail) => {
    const save = saveAlert(rule, { fail })
    const cancelled = vi.fn()
    const rejected = vi.fn()
    const resolved = vi.fn()
    expect(vi.getTimerCount()).toBe(0)

    const cancel = save.fork(cancelled, cancelled)
    save.fork(rejected, resolved)
    await vi.advanceTimersByTimeAsync(449)
    expect(rejected).not.toHaveBeenCalled()
    expect(resolved).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(2)
    cancel()
    expect(vi.getTimerCount()).toBe(1)

    await vi.advanceTimersByTimeAsync(1)
    expect(cancelled).not.toHaveBeenCalled()
    expect(rejected.mock.calls).toEqual(fail ? [[failure("unavailable")]] : [])
    expect(resolved.mock.calls).toEqual(fail ? [] : [[rule]])
    expect(vi.getTimerCount()).toBe(0)
  })
})
