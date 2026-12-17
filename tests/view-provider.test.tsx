// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing"
import { afterEach, expect, test } from "vitest"
import { ViewProvider, useView } from "@desk/use-view"

afterEach(cleanup)

function setup() {
  const changes: UrlUpdateEvent[] = []
  const { result } = renderHook(useView, {
    wrapper: ({ children }) => (
      <NuqsTestingAdapter hasMemory searchParams="?region=eu&period=2025-06&from=2025-06" onUrlUpdate={(change) => changes.push(change)}>
        <ViewProvider>{children}</ViewProvider>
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
