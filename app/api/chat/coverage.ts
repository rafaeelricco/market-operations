/*
Prepared answers must cite the dates and subjects in the question.
Numeric dates use US month-first order or ISO year-first order. Only the risk answer covers a partial quarter.
The latest cited month is the answer period. Earlier months supply comparison baselines.
*/

export { normalizeQuestion, scopeOf, coversScope }

import type { Citation } from "@domain/citations"
import { LATEST_PERIOD, PERIODS, previousPeriod, type Period } from "@domain/ids"
import { catalog, marketsOf, productsOf, regionsOf } from "@server/catalog"

type DateRange = { months: Period[]; unit: "month" | "quarter" | "half" | "year" }
type Scope = { phrase: string; dates: DateRange[] }

const normalizeQuestion = (question: string): string =>
  question
    .replace(/\bUS\b/g, "United States")
    .toLowerCase()
    .replace(/\b(?:the us|u\.s|usa)\b/g, "united states")
    .replace(/\bu\.?k\b/g, "united kingdom")
    .replace(/\be\.?u\b/g, "europe")
    .replace(/'/g, "’")
    .replace(/’(\d{2})\b/g, " 20$1")
    .replace(/\bfy\s*(?=\d{4}\b)/g, "")
    .replace(/\s+/g, " ")

const projection =
  /\b(?:will|next fiscal year|year[ -]end|end of (?:the |this )?year|in (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?:days?|weeks?|months?|quarters?|years?))\b/

function scopeOf(question: string): Scope | null {
  const dates = datesIn(question)
  if (projection.test(question) || dates.some(({ months }) => months.length === 0)) return null

  const phrase = question
    .replace(datePhrase, " ")
    .replace(/[?.,!]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:give me a|tell us about|may i see) /, "")
  return { phrase, dates }
}

function coversScope({ phrase, dates }: Scope, citations: readonly Citation[], quarterToDate: boolean): boolean {
  if (dates.some(({ unit }) => unit !== "month" && !(unit === "quarter" && quarterToDate))) return false
  const named = subjects.filter(({ name }) => phrase.includes(name))
  const groups = named.length === 0 ? [citations] : named.map(({ key, id }) => citations.filter((source) => source[key] === id))
  return groups.every((sources) => coversDates(sources, dates))
}

function coversDates(citations: readonly Citation[], dates: readonly DateRange[]): boolean {
  const periods = new Set(citations.map((source) => source.period ?? LATEST_PERIOD))
  const latest = PERIODS.findLast((period) => periods.has(period))
  if (!latest) return false
  if (dates.length === 0) return true
  return dates.some(({ months }) => months.includes(latest)) && dates.every(({ months }) => months.some((month) => periods.has(month)))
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
const day = "(?:[ /-](?:0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?)?"
const monthFirst = `(${labels.join("|")})\\.?${day}(?: of)?[,/ -]+(${year})`
const yearFirst = `(${year})(?:[/ -]+(${labels.join("|")})${day})?`
const standalone = `(?!may\\s+(?:i|we|you)\\b)(${names})`
const date = new RegExp(`\\b(?:${monthFirst}|${yearFirst}|${standalone})\\b`, "g")

const datePhrase = new RegExp(`(?:\\b(?:in|on|for|and) (?:the )?)?${date.source}`, "g")

function unitOf(label: string | undefined): DateRange["unit"] {
  if (!label) return "year"
  if (/^h[12]$|half$/.test(label)) return "half"
  if (/^q[1-4]$|quarter$/.test(label)) return "quarter"
  return "month"
}

function datesIn(question: string): DateRange[] {
  return Array.from(question.matchAll(date), ([, before, last, first, after, bare]) => {
    const year = first ?? last
    const label = before ?? after ?? bare
    const months = calendar.filter((month) => (!year || year === month.year) && (!label || month.labels.includes(label))).map((month) => month.period)
    return { months, unit: unitOf(label) }
  })
}
