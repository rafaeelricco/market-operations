// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing"
import { afterEach, expect, test, vi } from "vitest"
import { ViewProvider, useView } from "@desk/use-view"
import { catalog } from "@server/catalog"

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  history.replaceState(null, "", "/")
})

function setup(searchParams = "?region=eu&period=2025-06&from=2025-06", onWrite?: (change: UrlUpdateEvent) => void) {
  const changes: UrlUpdateEvent[] = []
  function record(change: UrlUpdateEvent) {
    changes.push(change)
    onWrite?.(change)
  }
  const { result, unmount } = renderHook(useView, {
    wrapper: ({ children }) => (
      <NuqsTestingAdapter hasMemory searchParams={searchParams} onUrlUpdate={record}>
        <ViewProvider markets={catalog.markets}>{children}</ViewProvider>
      </NuqsTestingAdapter>
    ),
  })
  return { result, changes, unmount }
}

function denyHistoryWrite(): never {
  throw new DOMException("History write limit reached", "SecurityError")
}

test("a blocked mirror still lets nuqs write the filter", async () => {
  const { result, changes } = setup("")
  const mirror = vi.spyOn(history, "replaceState").mockImplementationOnce(denyHistoryWrite)
  act(() => result.current.update({ search: "Germany" }))
  expect(mirror).toHaveBeenCalledOnce()
  await waitFor(() => expect(changes).toHaveLength(1))
  expect(changes[0]?.searchParams.get("search")).toBe("Germany")
})

test("a blocked origin write does not prevent leaving a record", async () => {
  history.replaceState({ evidenceOrigin: "?region=eu" }, "", "/?evidence=true&market=de")
  const { result, changes } = setup(location.search)
  history.replaceState(null, "")
  const write = vi.spyOn(history, "replaceState").mockImplementation(denyHistoryWrite)
  act(() => result.current.update({ evidence: false }))
  expect(write).toHaveBeenCalled()
  await waitFor(() => expect(changes).toHaveLength(1))
  expect(changes[0]?.searchParams.has("evidence")).toBe(false)
})

test("a rejected URL update leaves the origin untouched and a later edit can succeed", async () => {
  history.replaceState({ evidenceOrigin: "?region=eu" }, "", "/?evidence=true&market=de")
  const log = vi.spyOn(console, "error").mockImplementation(() => {})
  const failOnce = vi.fn().mockImplementationOnce(denyHistoryWrite)
  const { result, changes } = setup(location.search, failOnce)
  act(() => result.current.update({ search: "G" }))
  await waitFor(() => expect(log).toHaveBeenCalledOnce())
  expect(history.state.evidenceOrigin).toBe("?region=eu")
  act(() => result.current.update({ search: "Germany" }))
  await waitFor(() => expect(changes).toHaveLength(2))
  expect(changes[1]?.searchParams.get("search")).toBe("Germany")
  expect(log).toHaveBeenCalledOnce()
})

test("a late write cannot restore the previous origin over a different record", async () => {
  history.replaceState({ evidenceOrigin: "?region=eu" }, "", "/?evidence=true&market=de")
  const { result, changes } = setup(location.search, () => {
    history.replaceState({ evidenceOrigin: "?region=latam" }, "", "/?evidence=true&market=br")
  })
  act(() => result.current.update({ search: "Germany" }))
  await waitFor(() => expect(changes).toHaveLength(1))
  expect(history.state.evidenceOrigin).toBe("?region=latam")
})

test("a completed shallow write restores the missing origin for its own record", async () => {
  history.replaceState({ evidenceOrigin: "?region=eu" }, "", "/?evidence=true&market=de")
  const { result, changes } = setup(location.search, () => history.replaceState(null, ""))
  act(() => result.current.update({ search: "Germany" }))
  await waitFor(() => expect(changes).toHaveLength(1))
  expect(history.state?.evidenceOrigin).toBe("?region=eu")
})

test("a late shallow write cannot restore an origin after unmount", async () => {
  history.replaceState({ evidenceOrigin: "?region=eu" }, "", "/?evidence=true&market=de")
  const { result, changes, unmount } = setup(location.search, () => history.replaceState(null, ""))
  act(() => result.current.update({ search: "Germany" }))
  unmount()
  await waitFor(() => expect(changes).toHaveLength(1))
  expect(history.state).toBeNull()
})

test("a batch that opens another record never writes the old origin to the new entry", async () => {
  history.replaceState({ evidenceOrigin: "?region=eu" }, "", "/?evidence=true&market=de")
  const writes = vi.spyOn(history, "replaceState")
  const { result } = setup(location.search, ({ queryString }) => {
    history.replaceState(null, "", queryString)
    writes.mockClear()
  })
  act(() => {
    result.current.update({ search: "G" })
    result.current.update({ evidence: false, place: { type: "market", id: "br" } })
    result.current.update({ evidence: true, place: { type: "market", id: "us" } })
  })
  await waitFor(() => expect(history.state?.evidenceOrigin).toBe("?market=br&search=G"))
  expect(writes).toHaveBeenCalledOnce()
})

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
