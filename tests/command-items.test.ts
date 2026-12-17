import { expect, test } from "vitest"
import { commandItems } from "@desk/command-items"
import { LATEST_PERIOD } from "@domain/ids"
import { catalog } from "@server/catalog"
import { snapshotsAt } from "@server/metrics"

const snapshots = snapshotsAt(LATEST_PERIOD)

test("markets below forecast come first in catalog order even when their status suggests another order", () => {
  const rows = snapshots.map((row) => ({ ...row, attainment: row.id === "fr" || row.id === "it" ? 99 : 100 }))
  const items = commandItems("Europe", catalog, rows)
  expect(items.map((item) => item.key)).toEqual(["market-fr", "market-it", "market-de", "market-gb", "market-es", "ask"])
})

test("all words match across market, ISO code, region and status", () => {
  const items = commandItems("  RiSk  gb  EUROPE kingdom ", catalog, snapshots)
  expect(items.map((item) => item.key)).toEqual(["market-gb", "ask"])
  expect(items[0].detail).toBe("Europe · At risk")
})

test("an unmatched query always offers the trimmed question", () => {
  const items = commandItems("   What happened yesterday?  ", catalog, snapshots)
  expect(items).toHaveLength(1)
  expect(items[0]).toMatchObject({ type: "ask", question: "What happened yesterday?" })
})

test("a blank query opens the copilot without sending a question and offers alerts last", () => {
  const items = commandItems("  ", catalog, snapshots)
  expect(items.slice(-2)).toMatchObject([{ type: "ask", question: "" }, { type: "alerts" }])
})
