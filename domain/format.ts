/*
Display conventions for reporting months, dollar amounts, counts and changes.
Months use UTC. Rounding happens at display time, and a value that rounds to zero carries no sign.
*/

export {
  type Money,
  type Tone,
  formatPeriod,
  formatPeriodLong,
  formatPeriodTick,
  dollars,
  compact,
  percent,
  points,
  count,
  toneOf,
};

import type { Period } from "@domain/ids";

type Money = (value: number, signed?: boolean) => string;

const monthShort = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const monthLong = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const monthOnly = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
});
const dateOf = (period: string) => new Date(`${period}-01T00:00:00Z`);

const formatPeriod = (period: Period): string =>
  monthShort.format(dateOf(period));
const formatPeriodLong = (period: Period): string =>
  monthLong.format(dateOf(period));
const formatPeriodTick = (period: Period, withYear = false): string =>
  monthOnly.format(dateOf(period)) +
  (withYear || period.endsWith("-01") ? ` ’${period.slice(2, 4)}` : "");

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const twoDecimals = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const MINUS = "−";
const sign = (n: number, signed: boolean): string =>
  n < 0 ? MINUS : signed && n > 0 ? "+" : "";

const dollars = (n: number, signed = false): string => {
  const rounded = Math.round(n);
  return sign(rounded, signed) + usd.format(Math.abs(rounded));
};

const compact = (n: number, signed = false): string => {
  const v = Math.abs(n);
  const body =
    v >= 1e6
      ? `${twoDecimals.format(v / 1e6)}M`
      : v >= 1e4
        ? `${whole.format(v / 1e3)}K`
        : v >= 1e3
          ? `${oneDecimal.format(v / 1e3)}K`
          : whole.format(v);
  return (body === "0" ? "" : sign(n, signed)) + "$" + body;
};

const percent = (n: number, signed = false): string => {
  const body = oneDecimal.format(Math.abs(n));
  return (body === "0.0" ? "" : sign(n, signed)) + body + "%";
};

const points = (n: number): string => {
  const body = oneDecimal.format(Math.abs(n));
  return (body === "0.0" ? "" : sign(n, true)) + body + " pt";
};

const count = (n: number): string => whole.format(n);

type Tone = "positive" | "negative" | "neutral";
const toneOf = (delta: number): Tone =>
  delta < 0 ? "negative" : delta > 0 ? "positive" : "neutral";
