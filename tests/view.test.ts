import { createSerializer } from "nuqs"
import { createLoader } from "nuqs/server"
import { expect, test } from "vitest"
import { PERIODS } from "@domain/ids"
import { mayPortfolio } from "@/tests/views"
import { catalog } from "@server/catalog"
import { MONTHS, changeView as applyChanges, windowPeriods, type View } from "@domain/view"
import { isNavigation, isShallowUpdate, linkToView, queryOf, viewOf, viewParsers } from "@desk/query"

const changeView = (view: View, changes: Partial<View>): View => applyChanges(view, changes, catalog.markets)
const load = createLoader(viewParsers)
const serialize = createSerializer(viewParsers)
const viewAt = (search: string): View => viewOf(load(search))

test.each(["", "?market=xx&period=2030-01&months=7", "?attention=on_track"])("defaults to the May portfolio for query %j", (query) => {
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
    const reloaded = viewAt(serialize(queryOf(selected)))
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

test.each(["?market=de", "?mode=analyst", "?evidence=true"])("switching to %s pushes a history entry", (query) => {
  expect(isNavigation(mayPortfolio, viewAt(query))).toBe(true)
})

test.each(["?period=2026-03", "?search=Germany&compare2=mx", "?attention=at_risk"])("switching to %s replaces the current history entry", (query) => {
  expect(isNavigation(mayPortfolio, viewAt(query))).toBe(false)
})

test("only a complete month count selects a non-default window", () => {
  expect(viewAt("?months=6garbage").months).toBe(12)
  expect(viewAt("?months=24.5").months).toBe(12)
  expect(viewAt("?months=6").months).toBe(6)
})

test("market preferences and an extra comparison survive serialization without losing spaces", () => {
  const view = viewAt("?mode=analyst&market=de&compare=cn&compare2=jp&show=watchlist&search=United%20K%20&sort=gap.asc")
  expect(view).toMatchObject({
    show: "Watchlist",
    search: "United K ",
    compare: "cn",
    compare2: "jp",
    sort: { key: "gap", direction: "ascending" },
  })
  expect(viewAt(serialize(queryOf(view)))).toEqual(view)
})

test("the URL accepts all markets sorted by descending share", () => {
  expect(viewAt("?show=all&sort=marketShare.desc")).toMatchObject({
    show: "All",
    sort: { key: "marketShare", direction: "descending" },
  })
})

test.each(["at_risk", "off_track"])("a shared %s filter is separate from the market table and clears on All", (attention) => {
  const view = viewAt(`?attention=${attention}&show=watchlist`)
  expect(view.attention).toBe(attention)
  expect(viewAt(serialize(queryOf(view)))).toEqual(view)
  const cleared = linkToView("https://example.test/?attention=at_risk", { ...view, attention: "all" })
  expect(new URL(cleared).search).toBe("?show=watchlist")
})

test.each(["gap.asc.", "growth.asc.extra", "name.bad", "region.asc", "constructor.desc"])("invalid sort %s and unknown filters revert to the mode defaults", (sort) => {
  expect(viewAt(`?show=invalid&sort=${sort}&compare2=xx`)).toMatchObject({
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

test("only table and Attention preferences can skip fetching the board", () => {
  expect(isShallowUpdate({ search: "G", show: "All", sort: null, attention: "at_risk" })).toBe(true)
  expect(isShallowUpdate({ attention: "off_track", period: "2025-04" })).toBe(false)
  expect(isShallowUpdate({ compare2: "fr" })).toBe(false)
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
  expect(viewAt(serialize(queryOf(next)))).toMatchObject({ place: { type: "market", id }, compare, compare2 })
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
  const reloaded = viewAt(serialize(queryOf(back)))
  expect(reloaded).toMatchObject({ place: initial.place, compare, compare2 })
  const drill = changeView(reloaded, { place: { type: "market", id: primary } })
  expect(drill).toMatchObject({ compare, compare2 })
})

test("returning to a region keeps the market’s implicit peer when the regional default is already third", () => {
  const market = viewAt("?mode=analyst&market=br&compare2=mx")
  const region = changeView(market, { place: { type: "region", id: "latam" } })
  expect(viewAt(serialize(queryOf(region)))).toMatchObject({ place: { type: "region", id: "latam" }, compare: "cn", compare2: "mx" })
})

test("an unrelated region or the portfolio keeps its own defaults", () => {
  const current = viewAt("?market=mx&compare2=jp")
  for (const place of [{ type: "region", id: "apac" }, { type: "portfolio" }] as const) {
    expect(changeView(current, { place })).toMatchObject({ place, compare: null, compare2: "jp" })
  }
})
