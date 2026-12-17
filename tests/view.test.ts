import { createSerializer } from "nuqs"
import { createLoader } from "nuqs/server"
import { expect, test } from "vitest"
import { PERIODS } from "@domain/ids"
import { mayPortfolio } from "@/tests/views"
import { MONTHS, changeView, windowPeriods, type View } from "@domain/view"
import { isShallowUpdate, linkToView, queryOf, viewOf, viewParsers } from "@desk/query"

const load = createLoader(viewParsers)
const serialize = createSerializer(viewParsers)
const viewAt = (search: string): View => viewOf(load(search))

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
  expect(viewAt(serialize(queryOf(view)))).toEqual(view)
})

test("clearing Attention preserves the shared watchlist", () => {
  const view = viewAt("?attention=at_risk&show=watchlist")
  expect(view.attention).toBe("at_risk")
  expect(viewAt(serialize(queryOf(view)))).toEqual(view)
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

test("only table and Attention preferences can skip fetching the board", () => {
  expect(isShallowUpdate({ search: "G", show: "All", sort: null, attention: "at_risk" })).toBe(true)
  expect(isShallowUpdate({ attention: "off_track", period: "2025-04" })).toBe(false)
  expect(isShallowUpdate({ compare2: "fr" })).toBe(false)
})
