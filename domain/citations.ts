/*
The connection between a copilot answer and its numbered sources.

    citation --> evidenceOf --> absolute scope or an unresolved label
    evidence
        |-- attachCitations --> prefer the most specific product, place and month match
        +--> evidenceScope  --> summary of resolved places and periods

An omitted month means the latest period. An omitted product means all products.
Empty or inconsistent addresses and unknown ids keep their source number without a link.
*/

export {
  type Citation,
  type Evidence,
  evidenceOf,
  attachCitations,
  evidenceScope,
};

import { type Catalog, placeNameOf, productNameOf } from "@domain/catalog";
import type { ChatEvent } from "@api/chat";
import { formatPeriod, formatPeriodLong } from "@domain/format";
import {
  LATEST_PERIOD,
  isMarketId,
  isPeriod,
  isProductId,
  isRegionId,
  type MarketId,
  type Period,
  type RegionId,
} from "@domain/ids";
import type { Place, Scope } from "@domain/view";

type Citation = Extract<ChatEvent, { type: "done" }>["citations"][number];

type Evidence =
  | { type: "resolved"; index: number; scope: Scope; label: string }
  | { type: "unresolved"; index: number; label: string };

type Sentence = { text: string; sources: readonly Evidence[] };
type Paragraph = { sentences: Sentence[] };

type Field<T> =
  { type: "absent" } | { type: "known"; value: T } | { type: "unknown" };

const fieldOf = <T extends string>(
  raw: string | undefined,
  is: (value: string) => value is T,
): Field<T> =>
  raw === undefined
    ? { type: "absent" }
    : is(raw)
      ? { type: "known", value: raw }
      : { type: "unknown" };

const valueOf = <T>(field: Field<T>): T | null =>
  field.type === "known" ? field.value : null;

function evidenceOf(
  citation: Citation,
  index: number,
  catalog: Catalog,
): Evidence {
  const market = fieldOf(citation.marketId, isMarketId);
  const region = fieldOf(citation.regionId, isRegionId);
  const product = fieldOf(citation.productId, isProductId);
  const period = fieldOf(citation.period, isPeriod);
  const fields = [market, region, product, period];
  const unresolved: Evidence = {
    type: "unresolved",
    index,
    label: citation.label?.trim() || `Source ${index}`,
  };
  if (fields.some((field) => field.type === "unknown")) return unresolved;
  if (fields.every((field) => field.type === "absent")) return unresolved;
  const marketId = valueOf(market);
  const regionId = valueOf(region);
  if (marketId && regionId && catalog.markets[marketId].regionId !== regionId)
    return unresolved;
  const scope: Scope = {
    place: placeOf(marketId, regionId),
    product: valueOf(product),
    period: valueOf(period) ?? LATEST_PERIOD,
  };
  return { type: "resolved", index, scope, label: labelOf(scope, catalog) };
}

const placeOf = (market: MarketId | null, region: RegionId | null): Place =>
  market
    ? { type: "market", id: market }
    : region
      ? { type: "region", id: region }
      : { type: "portfolio" };

const labelOf = (scope: Scope, catalog: Catalog): string =>
  [
    productNameOf(scope.product, catalog),
    placeNameOf(scope.place, catalog),
    formatPeriod(scope.period),
  ]
    .filter((part) => part !== null)
    .join(" · ");

type Test = (sentence: string) => boolean;

function attachCitations(
  text: string,
  evidence: readonly Evidence[],
  catalog: Catalog,
): Paragraph[] {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.split(/(?<=[.!?])\s+(?=[A-Z“"])/));
  const flat = paragraphs.flat();
  const sources = Map.groupBy(evidence, (source) =>
    sentenceFor(flat, testsOf(source, catalog)),
  );
  let position = 0;
  return paragraphs.map((sentences) => ({
    sentences: sentences.map((text) => ({
      text,
      sources: sources.get(position++) ?? [],
    })),
  }));
}

const sentenceFor = (
  sentences: readonly string[],
  tests: readonly Test[],
): number => {
  for (const test of tests) {
    const index = sentences.findIndex(test);
    if (index >= 0) return index;
  }
  return sentences.length - 1;
};

const testsOf = (source: Evidence, catalog: Catalog): Test[] => {
  switch (source.type) {
    case "unresolved":
      return [];
    case "resolved": {
      const { product, period, place } = source.scope;
      const month = monthPattern(period);
      const productLabel = productNameOf(product, catalog);
      const placeLabel =
        place.type === "portfolio" ? null : placeNameOf(place, catalog);
      const tests: Test[] = [];
      for (const label of [productLabel, placeLabel]) {
        if (!label) continue;
        tests.push(
          (s) => s.includes(label) && month.test(s),
          (s) => s.includes(label),
        );
      }
      tests.push((s) => month.test(s));
      return tests;
    }
    default:
      return source satisfies never;
  }
};

const monthPattern = (period: Period): RegExp => {
  const long = formatPeriodLong(period).split(" ")[0];
  const short = formatPeriod(period).split(" ")[0];
  const year = period.slice(0, 4);
  return new RegExp(
    `\\b(?:${long}|${short})\\b(?:\\s+${year}\\b|(?!\\s+\\d{4}\\b))`,
  );
};

type Resolved = Extract<Evidence, { type: "resolved" }>;

function evidenceScope(
  evidence: readonly Evidence[],
  catalog: Catalog,
): string {
  const resolved = evidence.filter(
    (source): source is Resolved => source.type === "resolved",
  );
  const places = unique(
    resolved.map((source) => placeNameOf(source.scope.place, catalog)),
  );
  const periods = unique(resolved.map((source) => source.scope.period)).sort();
  const first = periods[0];
  const last = periods.at(-1);
  if (!first || !last) return "";
  const where = places.length === 1 ? places[0] : `${places.length} places`;
  return `${where} · ${periodRange(first, last)}`;
}

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

const periodRange = (first: Period, last: Period): string => {
  if (first === last) return formatPeriod(first);
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  const start = sameYear
    ? formatPeriod(first).split(" ")[0]
    : formatPeriod(first);
  return `${start} – ${formatPeriod(last)}`;
};
