/*
Prepared answers must cite the dates and subjects in the question.
Numeric dates use US month-first order or ISO year-first order. Only the risk answer covers a partial quarter.
Impossible dates leave a question unsupported. Projections and valid dates outside the data take priority.
The latest cited month is the answer period. Earlier months supply comparison baselines.

`normalizeQuestion` folds common rewordings into the wording the fixture phrases use.
`questionInView` names the market, region, product or month that a question points at in the dashboard view.
It returns `null` when the view cannot name one, which leaves the question unsupported.
*/

export { normalizeQuestion, questionInView, scopeOf, coversScope }

import type { ChatContext, Citation } from "@api/chat-contract"
import { marketsOf, regionsOf, productsOf } from "@domain/catalog"
import { LATEST_PERIOD, PERIODS, isMarketId, isPeriod, isProductId, isRegionId, previousPeriod, type Period } from "@domain/ids"
import { catalog } from "@server/catalog"

type DateRange = { months: Period[]; unit: "month" | "quarter" | "half" | "year" }
type Scope = { type: "scope"; phrase: string; dates: DateRange[] }
type View = Record<"market" | "region" | "product" | "place" | "month", string | undefined>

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
    .trim()
    .replace(/^(?:(?:(?:can|could) you|please),? )+/, "")
    .replace(/\bwhat is\b/g, "what’s")
    .replace(/\bwhat markets\b/g, "which markets")
    .replace(/\b(?:vs\b\.?|versus\b)/g, "and")
    .replace(/\b(?:drop|fall|decline|decrease)\b/g, "dip")
    .replace(/\b(?:dropped|fell|declined|decreased)\b/g, "dipped")

const viewReferences: readonly { pattern: RegExp; nameIn: (view: View) => string | undefined }[] = [
  { pattern: /\bthis (?:market|country)\b/g, nameIn: (view) => view.market },
  { pattern: /\bthis region\b/g, nameIn: (view) => view.region },
  { pattern: /\bthis product\b/g, nameIn: (view) => view.product },
  { pattern: /\bthis month\b/g, nameIn: (view) => view.month ?? "this month" },
  { pattern: /\b(?:this period|the selected month)\b/g, nameIn: (view) => view.month },
  { pattern: /\b(?:in )?here\b(?!’)/g, nameIn: (view) => view.place && `in ${view.place}` },
]

function questionInView(question: string, context: ChatContext = {}): string | null {
  const view = viewOf(context)
  let resolved = question
  for (const { pattern, nameIn } of viewReferences) {
    if (resolved.search(pattern) === -1) continue
    const name = nameIn(view)
    if (name === undefined) return null
    resolved = resolved.replace(pattern, name)
  }
  return resolved
}

const known = <Id extends string, Row>(id: string | undefined, isId: (value: string) => value is Id, rows: Readonly<Record<Id, Row>>): Row | undefined =>
  id !== undefined && isId(id) ? rows[id] : undefined

function viewOf({ marketId, regionId, productId, period }: ChatContext): View {
  const market = known(marketId, isMarketId, catalog.markets)
  const region = market ? catalog.regions[market.regionId] : known(regionId, isRegionId, catalog.regions)
  const product = known(productId, isProductId, catalog.products)
  const month = period !== undefined && isPeriod(period) ? `${monthOf(period)} ${period.slice(0, 4)}` : undefined
  return {
    market: market?.name.toLowerCase(),
    region: region?.name.toLowerCase(),
    product: product?.name.toLowerCase(),
    place: (market ?? region)?.name.toLowerCase(),
    month,
  }
}

const projection =
  /\b(?:will|next fiscal year|year[ -]end|end of (?:the |this )?year|in (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?:days?|weeks?|months?|quarters?|years?))\b/

function scopeOf(question: string): Scope | { type: "outside" } | { type: "malformed" } {
  const dates = datesIn(question)
  if (projection.test(question) || dates.some((range) => range?.months.length === 0)) return { type: "outside" }
  if (!dates.every((range) => range !== null)) return { type: "malformed" }

  const phrase = question
    .replace(datePhrase, " ")
    .replace(/[?.,!]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:give me a|tell us about|may i see) /, "")
  return { type: "scope", phrase, dates }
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
const monthOf = (period: Period) => monthName.format(new Date(`${period}-01T00:00:00Z`)).toLowerCase()
const quarterOf = (period: Period) => Math.ceil(Number(period.slice(5)) / 3)
const ordinals = ["first", "second", "third", "fourth"]

function labelsFor(period: Period): string[] {
  const month = period.slice(5)
  const name = monthOf(period)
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
const dateLabel = `\\d{1,2}|${names}`
const year = "(?:19|20|21)\\d{2}"
const optionalDay = "(?:[ /-](\\d{1,2})(?:st|nd|rd|th)?)?"
const monthFirst = `(${dateLabel})\\.?${optionalDay}(?: of)?[,/ -]+(${year})`
const yearFirst = `(${year})(?:[/ -]+(${dateLabel})${optionalDay})?`
const standalone = `(?!may\\s+(?:i|we|you)\\b)(${names})`
const date = new RegExp(`\\b(?:${monthFirst}|${yearFirst}|${standalone})\\b`, "g")

const datePhrase = new RegExp(`(?:\\b(?:in|on|for|and) (?:the )?)?${date.source}`, "g")

function unitOf(label: string | undefined): DateRange["unit"] {
  if (!label) return "year"
  if (/^h[12]$|half$/.test(label)) return "half"
  if (/^q[1-4]$|quarter$/.test(label)) return "quarter"
  return "month"
}

function isCalendarDay(year: string, period: Period, day: number): boolean {
  const lastDay = new Date(Date.UTC(Number(year), Number(period.slice(5)), 0)).getUTCDate()
  return day >= 1 && day <= lastDay
}

function datesIn(question: string): (DateRange | null)[] {
  return Array.from(question.matchAll(date), ([, usLabel, usDay, usYear, isoYear, isoLabel, isoDay, bare]) => {
    const year = usYear ?? isoYear
    const label = usLabel ?? isoLabel ?? bare
    const day = usDay ?? isoDay
    const unit = unitOf(label)
    const candidates = calendar.filter((month) => !label || month.labels.includes(label))
    if (!candidates[0]) return null
    if (day && (!year || unit !== "month" || !isCalendarDay(year, candidates[0].period, Number(day)))) return null
    const months = candidates.filter((month) => !year || year === month.year).map((month) => month.period)
    return { months, unit }
  })
}
