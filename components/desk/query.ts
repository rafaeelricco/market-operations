/*
The Desk URL contract normalizes selection and decides which changes create history entries.
A valid market wins over a region. Both the server loader and client hook use the same parsers.
*/

export { viewParsers, viewOf, queryOf, isNavigation };

import {
  parseAsBoolean,
  createParser,
  parseAsStringLiteral,
  type inferParserType,
} from "nuqs/server";
import {
  LATEST_PERIOD,
  MARKET_IDS,
  PERIODS,
  PRODUCT_IDS,
  REGION_IDS,
} from "@domain/ids";
import {
  MONTHS,
  METRICS,
  MODES,
  PORTFOLIO,
  monthWindow,
  samePlace,
  type View,
} from "@domain/view";

const parseAsPeriod = parseAsStringLiteral(PERIODS);

const parseAsMonths = createParser({
  parse: (raw) => MONTHS.find((n) => String(n) === raw) ?? null,
  serialize: String,
});

const viewParsers = {
  from: parseAsPeriod,
  period: parseAsPeriod.withDefault(LATEST_PERIOD),
  months: parseAsMonths.withDefault(12),
  market: parseAsStringLiteral(MARKET_IDS),
  region: parseAsStringLiteral(REGION_IDS),
  product: parseAsStringLiteral(PRODUCT_IDS),
  compare: parseAsStringLiteral(MARKET_IDS),
  evidence: parseAsBoolean.withDefault(false),
  mode: parseAsStringLiteral(MODES).withDefault("executive"),
  metric: parseAsStringLiteral(METRICS).withDefault("attainment"),
};
type Query = inferParserType<typeof viewParsers>;

const viewOf = ({ market, region, ...rest }: Query): View => ({
  ...rest,
  place: market
    ? { type: "market", id: market }
    : region
      ? { type: "region", id: region }
      : PORTFOLIO,
  from: monthWindow(rest.period, rest.months, rest.from).from,
});

const queryOf = (view: View): Query => ({
  market: view.place.type === "market" ? view.place.id : null,
  region: view.place.type === "region" ? view.place.id : null,
  product: view.product,
  period: view.period,
  months: view.months,
  from: view.from,
  mode: view.mode,
  metric: view.metric,
  compare: view.compare,
  evidence: view.evidence,
});

const isNavigation = (view: View, next: View): boolean =>
  !samePlace(view.place, next.place) ||
  view.product !== next.product ||
  view.mode !== next.mode ||
  view.evidence !== next.evidence;
