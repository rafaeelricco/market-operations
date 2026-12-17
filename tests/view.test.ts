import { expect, test } from "vitest"
import { PERIODS } from "@domain/ids"
import { mayPortfolio } from "@/tests/views"
import { catalog } from "@server/catalog"
import { MONTHS, changeView as applyChanges, radarSelection, windowPeriods, type View } from "@domain/view"
import { isShallowUpdate, linkToView, loadQuery, queryOf, serializeFilters, serializeQuery, viewOf } from "@desk/query"

const changeView = (view: View, changes: Partial<View>): View => applyChanges(view, changes, catalog.markets)
const viewAt = (search: string): View => viewOf(loadQuery(search))

test.each(["", "?market=xx&period=2030-01&months=6garbage&attention=on_track"])("defaults to the May portfolio for query %j", (query) => {
  expect(viewAt(query)).toEqual(mayPortfolio)
})

test("a market takes precedence over a conflicting region", () => {
  expect(viewAt("?market=de&region=apac").place).toEqual({
    type: "market",
    id: "de",
  })
})

test.each(MONTHS)("every selected month fits a %i-month window", (months) => {
  for (const period of PERIODS) {
    const shown = windowPeriods(changeView(mayPortfolio, { period, months }))
    expect(shown).toHaveLength(months)
    expect(shown).toContain(period)
  }
})

test.each(MONTHS)("selecting a visible month preserves the %i-month window after reload", (months) => {
  const view = changeView(mayPortfolio, { months })
  const ticks = windowPeriods(view)
  for (const period of ticks) {
    const selected = changeView(view, { period })
    const reloaded = viewAt(serializeQuery(queryOf(selected)))
    expect(reloaded).toEqual(selected)
    expect(windowPeriods(reloaded)).toEqual(ticks)
  }
})

test("leaving or resizing the window clears its pinned start", () => {
  const pinned = changeView(mayPortfolio, { period: "2025-06" })
  expect(pinned.from).toBe("2025-06")
  expect(changeView(pinned, { period: "2024-06" }).from).toBeNull()
  expect(changeView(pinned, { months: 6 }).from).toBeNull()
})

test("an invalid window start in the URL is ignored", () => {
  expect(viewAt("?period=2025-02&from=2026-04").from).toBeNull()
})

test("market preferences and an extra comparison survive serialization without losing spaces", () => {
  const view = viewAt("?mode=analyst&market=de&product=veltrix&compare=cn&compare2=jp&show=watchlist&search=United%20K%20&sort=gap.asc")
  expect(view).toMatchObject({
    product: "veltrix",
    show: "Watchlist",
    search: "United K ",
    compare: "cn",
    compare2: "jp",
    sort: { key: "gap", direction: "ascending" },
  })
  expect(viewAt(serializeQuery(queryOf(view)))).toEqual(view)
})

test("clearing Attention preserves the shared watchlist", () => {
  const view = viewAt("?attention=at_risk&show=watchlist")
  expect(view.attention).toBe("at_risk")
  expect(viewAt(serializeQuery(queryOf(view)))).toEqual(view)
  const cleared = linkToView("https://example.test/?attention=at_risk", { ...view, attention: "all" })
  expect(new URL(cleared).search).toBe("?show=watchlist")
})

test("invalid sort and unknown filters revert to the mode defaults", () => {
  expect(viewAt("?show=invalid&sort=constructor.desc&compare2=xx")).toMatchObject({
    show: null,
    sort: null,
    compare2: null,
    search: "",
  })
})

test("a newly copied URL uses pending edits, clears stale scope and preserves unrelated state", () => {
  const base = "https://example.test/?market=de&search=France&sort=gap.desc&fail=1#desk"
  const pending = changeView(mayPortfolio, {
    search: "A & B+%",
    show: "All",
    compare2: "ca",
  })
  const copy = new URL(linkToView(base, pending))
  expect(copy.hash).toBe("#desk")
  expect(Object.fromEntries(copy.searchParams)).toEqual({
    search: "A & B+%",
    show: "all",
    compare2: "ca",
    fail: "1",
  })
  expect(viewAt(copy.search)).toEqual(pending)
})

test("mirroring filters leaves the committed board, unrelated settings and fragment intact", () => {
  const current = "https://example.test/?market=de&period=2025-09&search=old&fail=1#desk"
  const pending = viewAt("?market=br&show=all&attention=at_risk&sort=gap.asc")
  const url = new URL(serializeFilters(current, pending))
  expect(Object.fromEntries(url.searchParams)).toEqual({
    market: "de",
    period: "2025-09",
    fail: "1",
    show: "all",
    attention: "at_risk",
    sort: "gap.asc",
  })
  expect(url.hash).toBe("#desk")
})

test("only table and Attention preferences can skip fetching the board", () => {
  expect(isShallowUpdate({ search: "G", show: "All", sort: null, attention: "at_risk" })).toBe(true)
  expect(isShallowUpdate({ attention: "off_track", period: "2025-04" })).toBe(false)
  expect(isShallowUpdate({ compare2: "fr" })).toBe(false)
})

test("regional defaults and drills need only each market's region", () => {
  const markets = { ...catalog.markets, de: { regionId: "na" } } as const
  const view = viewAt("?region=eu&compare2=jp")
  expect(radarSelection(view, markets)).toEqual({ primary: "gb", comparison: "fr", third: "jp" })
  const drill = applyChanges(view, { place: { type: "market", id: "fr" } }, markets)
  expect(drill).toMatchObject({ compare: "gb", compare2: "jp" })
})

test.each([
  ["?market=br&compare=mx&compare2=cn", "mx", "br", "cn"],
  ["?region=apac&compare2=in", "in", "cn", "jp"],
  ["?market=jp&compare=cn&compare2=in", "in", "cn", "jp"],
  ["?compare2=in", "cn", "de", "in"],
  ["?market=jp&compare2=cn", "cn", null, "cn"],
  ["?region=latam&compare2=br", "br", null, "br"],
  ["?region=latam&compare=br&compare2=cn", "br", "mx", "cn"],
  ["?region=latam&compare=mx", "mx", "mx", null],
] as const)("a drill from %s into %s swaps a selected peer with the primary only for a distinct trio", (query, id, compare, compare2) => {
  const next = changeView(viewAt(query), { place: { type: "market", id } })
  expect(viewAt(serializeQuery(queryOf(next)))).toMatchObject({ place: { type: "market", id }, compare, compare2 })
})

test("explicit choices, resets and evidence navigation take precedence over a comparison swap", () => {
  const trio = viewAt("?region=apac&compare=cn&compare2=in")
  const place = { type: "market", id: "in" } as const
  expect(changeView(trio, { place, compare2: "au" })).toMatchObject({ compare: "cn", compare2: "au" })
  expect(changeView(trio, { place, compare: null, compare2: null })).toMatchObject({ compare: null, compare2: null })
  expect(changeView(trio, { place, evidence: true })).toMatchObject({ compare: "cn", compare2: "in" })
  expect(changeView({ ...trio, evidence: true }, { place, evidence: false })).toMatchObject({ compare: "cn", compare2: "in" })
})

test.each([
  ["latam", "br", "mx", "cn", "mx"],
  ["apac", "jp", "cn", "in", "in"],
] as const)("returning to %s after selecting a peer keeps the trio for the next drill", (region, primary, compare, compare2, peer) => {
  const initial = viewAt(`?mode=analyst&region=${region}&compare2=${compare2}`)
  const market = changeView(initial, { place: { type: "market", id: peer } })
  const back = changeView(market, { place: initial.place })
  const reloaded = viewAt(serializeQuery(queryOf(back)))
  expect(reloaded).toMatchObject({ place: initial.place, compare, compare2 })
  const drill = changeView(reloaded, { place: { type: "market", id: primary } })
  expect(drill).toMatchObject({ compare, compare2 })
})

test("returning to a region keeps the market’s implicit peer when the regional default is already third", () => {
  const market = viewAt("?mode=analyst&market=br&compare2=mx")
  const region = changeView(market, { place: { type: "region", id: "latam" } })
  expect(viewAt(serializeQuery(queryOf(region)))).toMatchObject({ place: { type: "region", id: "latam" }, compare: "cn", compare2: "mx" })
})

test("an unrelated region or the portfolio keeps its own defaults", () => {
  const current = viewAt("?market=mx&compare2=jp")
  for (const place of [{ type: "region", id: "apac" }, { type: "portfolio" }] as const) {
    expect(changeView(current, { place })).toMatchObject({ place, compare: null, compare2: "jp" })
  }
})
