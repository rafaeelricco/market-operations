// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing"
import { afterEach, expect, test } from "vitest"
import { ViewProvider, useView } from "@desk/use-view"
import { catalog } from "@server/catalog"

afterEach(cleanup)

function setup(searchParams = "?region=eu&period=2025-06&from=2025-06") {
  const changes: UrlUpdateEvent[] = []
  const { result } = renderHook(useView, {
    wrapper: ({ children }) => (
      <NuqsTestingAdapter hasMemory searchParams={searchParams} onUrlUpdate={(change) => changes.push(change)}>
        <ViewProvider markets={catalog.markets}>{children}</ViewProvider>
      </NuqsTestingAdapter>
    ),
  })
  return { result, changes }
}

test("table and Attention filters in one event use the latest preferences in one shallow replacement", async () => {
  const { result, changes } = setup()
  const sort = { key: "growth", direction: "descending" } as const
  act(() => {
    result.current.update({ search: "United K" })
    result.current.update({ show: "All" })
    result.current.update({ attention: "at_risk" })
    result.current.update({ sort })
  })
  expect(result.current.view).toMatchObject({
    search: "United K",
    show: "All",
    attention: "at_risk",
    sort,
    from: "2025-06",
  })
  await waitFor(() => expect(changes).toHaveLength(1))
  expect(changes[0]?.options).toMatchObject({
    history: "replace",
    shallow: true,
  })
  expect(changes[0]?.searchParams.get("search")).toBe("United K")
  expect(changes[0]?.searchParams.get("attention")).toBe("at_risk")
})

test("a citation remembers the table edit even before its URL has been written", async () => {
  const { result, changes } = setup()
  act(() => {
    result.current.update({ search: "Germany" })
    result.current.update({
      evidence: true,
      place: { type: "market", id: "de" },
      period: "2026-03",
    })
  })
  expect(result.current.evidenceOrigin).toMatchObject({
    search: "Germany",
    place: { type: "region", id: "eu" },
    period: "2025-06",
    from: "2025-06",
  })
  expect(result.current.view).toMatchObject({
    search: "Germany",
    evidence: true,
    period: "2026-03",
  })
  await waitFor(() => expect(changes).toHaveLength(1))
  expect(changes[0]?.options).toMatchObject({
    history: "push",
    shallow: false,
  })
})

test.each([
  ["?mode=analyst&region=latam&compare2=cn", "mx"],
  ["?mode=analyst&region=latam&compare2=gb", "mx"],
  ["?mode=analyst&region=latam&compare=jp&compare2=cn", "jp"],
  ["?mode=analyst&region=latam", null],
] as const)("drilling into Brazil preserves the comparison for %s", async (query, peer) => {
  const { result, changes } = setup(query)
  act(() => result.current.update({ place: { type: "market", id: "br" } }))
  await waitFor(() => expect(changes).toHaveLength(1))
  expect(changes[0]?.options).toMatchObject({ history: "push", shallow: false })
  expect(changes[0]?.searchParams.get("compare")).toBe(peer)
  expect(changes[0]?.searchParams.get("compare2")).toBe(new URLSearchParams(query).get("compare2"))
})

test.each([null, "jp"] as const)("a pending third selection and drill keep the latest peer (%s)", async (peer) => {
  const { result, changes } = setup("?mode=analyst&region=latam")
  act(() => {
    result.current.update({ compare2: "cn" })
    if (peer) result.current.update({ compare: peer })
    result.current.update({ place: { type: "market", id: "br" }, period: "2026-03" })
  })
  await waitFor(() => expect(changes).toHaveLength(1))
  expect(result.current.view).toMatchObject({ compare: peer ?? "mx", compare2: "cn", period: "2026-03" })
})
