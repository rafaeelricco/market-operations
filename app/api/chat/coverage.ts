/*
Prepared answers must cite the dates and subjects in the question.
Numeric dates use US month-first order or ISO year-first order. A quarter or half can be partial.
The latest cited month is the answer period. Earlier months supply comparison baselines.
*/

export { normalizeQuestion, coverageOf }

import type { Citation } from "@domain/citations"
import { LATEST_PERIOD, PERIODS, previousPeriod, type Period } from "@domain/ids"
import { catalog, marketsOf, productsOf, regionsOf } from "@server/catalog"

type Coverage = "outside" | "unmatched" | "covered"

const normalizeQuestion = (question: string): string =>
  question
    .replace(/\bUS\b/g, "United States")
    .toLowerCase()
    .replace(/\b(?:the us|u\.s|usa)\b/g, "united states")
    .replace(/\bu\.?k\b/g, "united kingdom")
    .replace(/\be\.?u\b/g, "europe")
    .replace(/['’](\d{2})\b/g, "20$1")

function coverageOf(question: string, citations: readonly Citation[]): Coverage {
  const dates = datesIn(question)
  if (dates.some((months) => months.length === 0)) return "outside"
  if (/\b(?:last|previous) (?:week|quarter|year)\b/.test(question)) return "unmatched"

  const named = subjects.filter(({ name }) => question.includes(name))
  const groups = named.length === 0 ? [citations] : named.map(({ key, id }) => citations.filter((source) => source[key] === id))
  return groups.every((sources) => coversDates(sources, dates)) ? "covered" : "unmatched"
}

function coversDates(citations: readonly Citation[], dates: readonly Period[][]): boolean {
  const periods = new Set(citations.map((source) => source.period ?? LATEST_PERIOD))
  const latest = PERIODS.findLast((period) => periods.has(period))
  if (!latest) return false
  if (dates.length === 0) return true
  return dates.some((months) => months.includes(latest)) && dates.every((months) => months.some((month) => periods.has(month)))
}

const subjectsOf = (items: readonly { id: string; name: string }[], key: "marketId" | "regionId" | "productId") => items.map(({ id, name }) => ({ key, id, name: name.toLowerCase() }))

const subjects = [...subjectsOf(marketsOf(catalog), "marketId"), ...subjectsOf(regionsOf(catalog), "regionId"), ...subjectsOf(productsOf(catalog), "productId")]

const monthName = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" })
const quarterOf = (period: Period) => Math.ceil(Number(period.slice(5)) / 3)
const ordinals = ["first", "second", "third", "fourth"]

function labelsFor(period: Period): string[] {
  const month = period.slice(5)
  const name = monthName.format(new Date(`${period}-01T00:00:00Z`)).toLowerCase()
  const quarter = quarterOf(period)
  const labels = [String(Number(month)), month, name, name.slice(0, 3), `q${quarter}`, `${ordinals[quarter - 1]} quarter`]
  labels.push(...(quarter <= 2 ? ["h1", "first half"] : ["h2", "second half"]))
  if (month === "09") labels.push("sept")
  if (period === LATEST_PERIOD) labels.push("this month", "current month", "latest month")
  if (period === previousPeriod(LATEST_PERIOD)) labels.push("last month", "previous month")
  if (quarter === quarterOf(LATEST_PERIOD) && period.slice(0, 4) === LATEST_PERIOD.slice(0, 4)) labels.push("this quarter", "current quarter")
  return labels
}

const calendar = PERIODS.map((period) => ({ period, year: period.slice(0, 4), labels: labelsFor(period) }))
const labels = [...new Set(calendar.flatMap((month) => month.labels))]
const names = labels.filter((label) => /^\D/.test(label)).join("|")
const year = "(?:19|20|21)\\d{2}"
const day = "(?:[ /-]\\d{1,2}(?:st|nd|rd|th)?)?"
const monthFirst = `(${labels.join("|")})\\.?${day}(?: of)?[,/ -]+(${year})`
const yearFirst = `(${year})(?:[/ -]+(${labels.join("|")}))?`
const standalone = `(?!may\\s+(?:i|we|you)\\b)(${names})`
const date = new RegExp(`\\b(?:${monthFirst}|${yearFirst}|${standalone})\\b`, "g")

function datesIn(question: string): Period[][] {
  return Array.from(question.matchAll(date), ([, before, last, first, after, bare]) => {
    const year = first ?? last
    const label = before ?? after ?? bare
    return calendar.filter((month) => (!year || year === month.year) && (!label || month.labels.includes(label))).map((month) => month.period)
  })
}
