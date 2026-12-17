/*
The connection between a copilot answer and its numbered sources.

    citation --> evidenceOf --> absolute scope or an unresolved label
    evidence
        |-- attachCitations --> prefer the most specific product, place and month match
        +--> evidenceScope  --> summary of resolved places and periods

An omitted month means the latest period. An omitted product means all products.
Empty or inconsistent addresses and unknown ids keep their source number without a link.
*/

export { type Evidence, evidenceOf, attachCitations, evidenceScope }

import { z } from "zod"
import type { Citation } from "@api/chat-contract"
import { type Catalog, placeNameOf, productNameOf } from "@domain/catalog"
import { formatPeriod, formatPeriodLong } from "@domain/format"
import { LATEST_PERIOD, MARKET_IDS, PERIODS, PRODUCT_IDS, REGION_IDS, type Period } from "@domain/ids"
import { type Scope, placeOf } from "@domain/view"

type Evidence = { type: "resolved"; index: number; scope: Scope; label: string } | { type: "unresolved"; index: number; label: string }

type Sentence = { text: string; sources: readonly Evidence[] }
type Paragraph = { sentences: Sentence[] }

const address = z
  .object({
    marketId: z.enum(MARKET_IDS).optional(),
    regionId: z.enum(REGION_IDS).optional(),
    productId: z.enum(PRODUCT_IDS).optional(),
    period: z.enum(PERIODS).optional(),
  })
  .refine((fields) => Object.values(fields).some((value) => value !== undefined))

function evidenceOf(citation: Citation, index: number, catalog: Catalog): Evidence {
  const unresolved: Evidence = { type: "unresolved", index, label: citation.label?.trim() || `Source ${index}` }
  const parsed = address.safeParse(citation)
  if (!parsed.success) return unresolved
  const { marketId = null, regionId = null, productId = null, period = LATEST_PERIOD } = parsed.data
  if (marketId && regionId && catalog.markets[marketId].regionId !== regionId) return unresolved
  const scope: Scope = { place: placeOf(marketId, regionId), product: productId, period }
  return { type: "resolved", index, scope, label: labelOf(scope, catalog) }
}

const labelOf = (scope: Scope, catalog: Catalog): string =>
  [productNameOf(scope.product, catalog), placeNameOf(scope.place, catalog), formatPeriod(scope.period)].filter((part) => part !== null).join(" · ")

type Test = (sentence: string) => boolean

function attachCitations(text: string, evidence: readonly Evidence[], catalog: Catalog): Paragraph[] {
  const paragraphs = text.split(/\n{2,}/).map((paragraph) => paragraph.split(/(?<=[.!?])\s+(?=[A-Z“"])/))
  const flat = paragraphs.flat()
  const sources = Map.groupBy(evidence, (source) => sentenceFor(flat, testsOf(source, catalog)))
  let position = 0
  return paragraphs.map((sentences) => ({
    sentences: sentences.map((text) => ({
      text,
      sources: sources.get(position++) ?? [],
    })),
  }))
}

const sentenceFor = (sentences: readonly string[], tests: readonly Test[]): number => {
  for (const test of tests) {
    const index = sentences.findIndex(test)
    if (index >= 0) return index
  }
  return sentences.length - 1
}

const testsOf = (source: Evidence, catalog: Catalog): Test[] => {
  switch (source.type) {
    case "unresolved":
      return []
    case "resolved": {
      const { product, period, place } = source.scope
      const month = monthPattern(period)
      const productLabel = productNameOf(product, catalog)
      const placeLabel = place.type === "portfolio" ? null : placeNameOf(place, catalog)
      const tests: Test[] = []
      for (const label of [productLabel, placeLabel]) {
        if (!label) continue
        tests.push(
          (s) => s.includes(label) && month.test(s),
          (s) => s.includes(label)
        )
      }
      tests.push((s) => month.test(s))
      return tests
    }
    default:
      return source satisfies never
  }
}

const monthPattern = (period: Period): RegExp => {
  const long = formatPeriodLong(period).split(" ")[0]
  const short = formatPeriod(period).split(" ")[0]
  const year = period.slice(0, 4)
  return new RegExp(`\\b(?:${long}|${short})\\b(?:\\s+${year}\\b|(?!\\s+\\d{4}\\b))`)
}

function evidenceScope(evidence: readonly Evidence[], catalog: Catalog): string {
  const resolved = evidence.filter((source) => source.type === "resolved")
  const places = unique(resolved.map((source) => placeNameOf(source.scope.place, catalog)))
  const periods = unique(resolved.map((source) => source.scope.period)).sort()
  const first = periods[0]
  const last = periods.at(-1)
  if (!first || !last) return ""
  const where = places.length === 1 ? places[0] : `${places.length} places`
  return `${where} · ${periodRange(first, last)}`
}

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)]

const periodRange = (first: Period, last: Period): string => {
  if (first === last) return formatPeriod(first)
  const sameYear = first.slice(0, 4) === last.slice(0, 4)
  const start = sameYear ? formatPeriod(first).split(" ")[0] : formatPeriod(first)
  return `${start} – ${formatPeriod(last)}`
}
