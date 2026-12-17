/*
The Desk URL contract normalizes selection and decides which changes create history entries.
A valid market wins over a region. Both the server loader and client hook use the same parsers.
*/

export { viewParsers, viewOf, queryOf, linkToView, isNavigation, isShallowUpdate }

import { parseAsBoolean, createParser, createSerializer, parseAsString, parseAsStringLiteral, type inferParserType } from "nuqs/server"
import { LATEST_PERIOD, MARKET_IDS, PERIODS, PRODUCT_IDS, REGION_IDS } from "@domain/ids"
import { ATTENTION_FILTERS, MONTHS, MARKET_KEYS, METRICS, MODES, PORTFOLIO, monthWindow, samePlace, type MarketShow, type MarketSort, type View } from "@domain/view"

const parseAsPeriod = parseAsStringLiteral(PERIODS)

const parseAsMonths = createParser({
  parse: (raw) => MONTHS.find((n) => String(n) === raw) ?? null,
  serialize: String,
})

const parseAsShow = createParser<MarketShow>({
  parse: (raw) =>
    raw === "watchlist" ? "Watchlist"
    : raw === "all" ? "All"
    : null,
  serialize: (show) => show.toLowerCase(),
})

const parseAsSort = createParser<MarketSort>({
  parse(raw) {
    const [name, order, extra] = raw.split(".")
    const key = MARKET_KEYS.find((id) => id === name)
    if (!key || extra !== undefined || (order !== "asc" && order !== "desc")) return null
    return { key, direction: order === "asc" ? "ascending" : "descending" }
  },
  serialize: ({ key, direction }) => `${key}.${direction === "ascending" ? "asc" : "desc"}`,
  eq: (a, b) => a.key === b.key && a.direction === b.direction,
})

const viewParsers = {
  from: parseAsPeriod,
  period: parseAsPeriod.withDefault(LATEST_PERIOD),
  months: parseAsMonths.withDefault(12),
  market: parseAsStringLiteral(MARKET_IDS),
  region: parseAsStringLiteral(REGION_IDS),
  product: parseAsStringLiteral(PRODUCT_IDS),
  compare: parseAsStringLiteral(MARKET_IDS),
  compare2: parseAsStringLiteral(MARKET_IDS),
  attention: parseAsStringLiteral(ATTENTION_FILTERS).withDefault("all"),
  search: parseAsString.withDefault(""),
  show: parseAsShow,
  sort: parseAsSort,
  evidence: parseAsBoolean.withDefault(false),
  mode: parseAsStringLiteral(MODES).withDefault("executive"),
  metric: parseAsStringLiteral(METRICS).withDefault("attainment"),
}
type Query = inferParserType<typeof viewParsers>

const viewOf = ({ market, region, ...rest }: Query): View => ({
  ...rest,
  place:
    market ? { type: "market", id: market }
    : region ? { type: "region", id: region }
    : PORTFOLIO,
  from: monthWindow(rest.period, rest.months, rest.from).from,
})

const queryOf = ({ place, ...rest }: View): Query => ({
  ...rest,
  market: place.type === "market" ? place.id : null,
  region: place.type === "region" ? place.id : null,
})

const serialize = createSerializer(viewParsers)
const linkToView = (url: string, view: View) => serialize(url, queryOf(view))

const isShallowUpdate = (changes: Partial<View>): boolean => Object.keys(changes).every((key) => key === "search" || key === "sort" || key === "show" || key === "attention")

const isNavigation = (view: View, next: View): boolean => !samePlace(view.place, next.place) || view.product !== next.product || view.mode !== next.mode || view.evidence !== next.evidence
