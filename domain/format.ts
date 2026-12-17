/*
Display conventions for reporting months, money, counts and changes.
Every reader sees one reporting locale and currency, so a shared link, a sales record and a Copilot answer show the same figure in every market.
Months use UTC. Rounding preserves the side of a target and the color band on a map or heatmap.
*/

export { type Money, type Tone, LOCALE, CURRENCY, CURRENCY_SYMBOL, formatPeriod, formatPeriodLong, formatPeriodTick, dollars, compact, percent, mapPercent, exactPercent, points, count, toneOf }

import type { Period } from "@domain/ids"
import { heatStep, mapBin } from "@domain/scales"
import type { Metric } from "@domain/view"

type Money = (value: number, signed?: boolean) => string

const LOCALE = "en-US"
const CURRENCY = "USD"

const monthShort = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})
const monthLong = new Intl.DateTimeFormat(LOCALE, {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})
const monthOnly = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  timeZone: "UTC",
})
const dateOf = (period: Period): Date => new Date(`${period}-01T00:00:00Z`)

const formatPeriod = (period: Period): string => monthShort.format(dateOf(period))
const formatPeriodLong = (period: Period): string => monthLong.format(dateOf(period))
const formatPeriodTick = (period: Period, withYear = false): string => monthOnly.format(dateOf(period)) + (withYear || period.endsWith("-01") ? ` ’${period.slice(2, 4)}` : "")

const money = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: CURRENCY,
  maximumFractionDigits: 0,
})
const CURRENCY_SYMBOL = money.formatToParts(0).find((part) => part.type === "currency")?.value ?? CURRENCY
const whole = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 })
const oneDecimal = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const twoDecimals = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const MINUS = "−"
const sign = (n: number, signed: boolean): string =>
  n < 0 ? MINUS
  : signed && n > 0 ? "+"
  : ""

const dollars = (n: number, signed = false): string => {
  const rounded = Math.round(n)
  return sign(rounded, signed) + money.format(Math.abs(rounded))
}

const compact = (n: number, signed = false): string => {
  const v = Math.abs(n)
  const body =
    v >= 1e6 ? `${twoDecimals.format(v / 1e6)}M`
    : v >= 1e4 ? `${whole.format(v / 1e3)}K`
    : v >= 1e3 ? `${oneDecimal.format(v / 1e3)}K`
    : whole.format(v)
  return (body === "0" ? "" : sign(n, signed)) + CURRENCY_SYMBOL + body
}

const exactPercent = (n: number, signed = false): string => {
  const value = Math.abs(n)
  return sign(n, signed) + (Number.isInteger(value) ? oneDecimal.format(value) : String(value)) + "%"
}

const nearBoundary = (n: number, target: number, signed: boolean): string => {
  const detail = twoDecimals.format(Math.abs(n))
  if (detail !== twoDecimals.format(Math.abs(target))) return sign(n, signed) + detail
  return (n < target ? "<" : ">") + sign(target, signed) + Math.abs(target)
}

const percent = (n: number, signed = false): string => {
  const body = oneDecimal.format(Math.abs(n))
  if (signed && n !== 0 && body === "0.0") return nearBoundary(n, 0, true) + "%"
  if (!signed && n > 0 && n !== 100 && body === "100.0") return nearBoundary(n, 100, false) + "%"
  return (body === "0.0" ? "" : sign(n, signed)) + body + "%"
}

const roundedTenth = (n: number): number => (Math.sign(n) * Math.round(Math.abs(n) * 10)) / 10

const mapPercent = (n: number, metric: Metric): string => {
  const rounded = roundedTenth(n)
  const signed = metric === "growth"
  if (mapBin(rounded, metric) !== mapBin(n, metric)) return nearBoundary(n, rounded, signed) + "%"
  return percent(n, signed)
}

const points = (n: number): string => {
  const rounded = roundedTenth(n)
  if ((n !== 0 && rounded === 0) || heatStep(rounded) !== heatStep(n)) return nearBoundary(n, rounded, true) + " pt"
  return sign(n, true) + oneDecimal.format(Math.abs(n)) + " pt"
}

const count = (n: number): string => whole.format(n)

type Tone = "positive" | "negative" | "neutral"
const toneOf = (delta: number): Tone =>
  delta < 0 ? "negative"
  : delta > 0 ? "positive"
  : "neutral"
