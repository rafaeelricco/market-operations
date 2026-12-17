/*
Shared URL state and navigation progress. Only server renders mark the board as pending.

Mirror filter edits in the current entry so a native reload or Back does not drop a queued change.
Only pass our own state on URL writes. Reusing the router's state would skip its URL synchronization.
While a board is loading, include its selection in the next render so a filter edit cannot cancel it.
During sustained typing, leave writes to nuqs so WebKit retains room for navigation in its history quota.
Evidence entries keep the return target out of shared links. A shallow URL write replaces that entry's state,
so restore its origin once nuqs has finished writing.
*/

"use client"

export { type UpdateView, ViewProvider, useView }

import { createSerializer, useQueryStates } from "nuqs"
import { createLoader } from "nuqs/server"
import { createContext, use, useEffect, useRef, useState, useTransition, type ReactNode } from "react"
import type { Catalog } from "@domain/catalog"
import { changeView, type View } from "@domain/view"
import { isNavigation, isShallowUpdate, queryOf, viewOf, viewParsers } from "@desk/query"

type UpdateView = (changes: Partial<View>) => void
type ViewContextValue = {
  view: View
  update: UpdateView
  pending: boolean
  evidenceOrigin: View | null
}

const ViewContext = createContext<ViewContextValue | null>(null)
const serialize = createSerializer(viewParsers)
const loadView = createLoader(viewParsers)

const MIRROR_LIMIT = 24
const HISTORY_WINDOW_MS = 10_000

function preserveFilters(view: View, writes: number[]) {
  const now = performance.now()
  const oldest = writes.at(-MIRROR_LIMIT)
  if (oldest !== undefined && now - oldest < HISTORY_WINDOW_MS) return
  const stored = viewOf(loadView(location.search))
  if (isNavigation(stored, view)) return
  const { attention, search, show, sort } = view
  const url = serialize(location.href, { attention, search, show, sort })
  if (url === location.href) return
  const evidenceOrigin: unknown = history.state?.evidenceOrigin
  history.replaceState(typeof evidenceOrigin === "string" ? { evidenceOrigin } : null, "", url)
  writes.push(now)
  if (writes.length > MIRROR_LIMIT) writes.shift()
}

function rememberOrigin(evidenceOrigin: View) {
  const origin = serialize(queryOf(evidenceOrigin))
  if (history.state?.evidenceOrigin !== origin) {
    history.replaceState({ ...history.state, evidenceOrigin: origin }, "")
  }
}

async function restoreAfterWrite(written: Promise<URLSearchParams>, origin: View) {
  const params = await written
  if (loadView(params).evidence && loadView(location.search).evidence) rememberOrigin(origin)
}

function saveEntry(entries: Map<string, View>, origin: View) {
  const key = window.navigation?.currentEntry?.key
  if (!key) return
  const live = new Set(window.navigation.entries().map((entry) => entry.key))
  for (const id of entries.keys()) {
    if (!live.has(id)) entries.delete(id)
  }
  entries.set(key, origin)
}

function ViewProvider({ children, markets }: { children: ReactNode; markets: Catalog["markets"] }) {
  const [pending, startTransition] = useTransition()
  const [query, setQuery] = useQueryStates(viewParsers)
  const view = viewOf(query)
  const [evidenceOrigin, setEvidenceOrigin] = useState<View | null>(null)
  const filterWrites = useRef<number[]>([])

  // The router may replace history.state while a month change is in flight.
  // The browser keeps the same entry key across those replacements.
  const origins = useRef(new Map<string, View>())

  useEffect(() => {
    function restoreOrigin() {
      const origin: unknown = history.state?.evidenceOrigin
      const key = window.navigation?.currentEntry?.key
      const saved = key ? origins.current.get(key) : undefined
      setEvidenceOrigin(typeof origin === "string" ? viewOf(loadView(origin)) : (saved ?? null))
    }
    restoreOrigin()
    window.addEventListener("popstate", restoreOrigin)
    return () => window.removeEventListener("popstate", restoreOrigin)
  }, [])

  useEffect(() => {
    if (pending || !query.evidence || !evidenceOrigin) return
    if (serialize(loadView(location.search)) !== serialize(query)) return
    rememberOrigin(evidenceOrigin)
  }, [pending, query, evidenceOrigin])

  const update: UpdateView = (changes) => {
    const navigate = isNavigation(view, { ...view, ...changes })
    const shallow = !pending && isShallowUpdate(changes)
    // A quick jump can leave the record before its pending render commits.
    if (navigate && view.evidence && evidenceOrigin && loadView(location.search).evidence) {
      saveEntry(origins.current, evidenceOrigin)
      rememberOrigin(evidenceOrigin)
    }
    const written = setQuery(
      (latest) => {
        const current = viewOf(latest)
        const next = changeView(current, changes, markets)
        if (shallow) preserveFilters(next, filterWrites.current)
        if (next.evidence !== current.evidence) {
          setEvidenceOrigin(next.evidence ? current : null)
        }
        return queryOf(next)
      },
      shallow ? { history: "replace", shallow: true } : { history: navigate ? "push" : "replace", shallow: false, startTransition }
    )
    if (shallow && evidenceOrigin) void restoreAfterWrite(written, evidenceOrigin)
  }

  return <ViewContext value={{ view, update, pending, evidenceOrigin }}>{children}</ViewContext>
}

function useView(): ViewContextValue {
  const context = use(ViewContext)
  if (!context) throw new Error("useView requires a ViewProvider")
  return context
}
