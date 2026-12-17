/*
Shared URL state and navigation progress. Only server renders mark the board as pending.

Mirror filter edits in the current entry so a native reload or Back does not drop a queued change.
Only pass our own state on URL writes. Reusing the router's state would skip its URL synchronization.
While a board is loading, include its selection in the next render so a filter edit cannot cancel it.
During sustained typing, leave writes to nuqs so WebKit retains room for navigation in its history quota.
Evidence entries keep the return target out of shared links. A shallow URL write replaces that entry's state,
so restore its origin only after the latest successful write to that record. Keep a copy by entry key across
router replacements. Browser limits can block these extra writes. Let nuqs perform the main update regardless.
Each update has its own token because nuqs can batch several updates under the same promise.
*/

"use client"

export { type UpdateView, ViewProvider, useView }

import { useQueryStates } from "nuqs"
import { createContext, use, useEffect, useRef, useState, useTransition, type ReactNode } from "react"
import type { Catalog } from "@domain/catalog"
import { changeView, radarSelection, type RadarSelection, type View } from "@domain/view"
import { isNavigation, isShallowUpdate, loadQuery, queryOf, serializeFilters, serializeQuery, viewOf, viewParsers, type Query } from "@desk/query"

type UpdateView = (changes: Partial<View>) => void
type ViewContextValue = {
  view: View
  radar: RadarSelection
  update: UpdateView
  pending: boolean
  evidenceOrigin: View | null
}

const ViewContext = createContext<ViewContextValue | null>(null)

const MIRROR_LIMIT = 24
const HISTORY_WINDOW_MS = 10_000

function replaceEntry(state: unknown, url?: string): void {
  try {
    history.replaceState(state, "", url)
  } catch (error) {
    if (!(error instanceof DOMException && (error.name === "SecurityError" || error.name === "DataCloneError"))) throw error
  }
}

function preserveFilters(view: View, writes: number[]): void {
  const now = performance.now()
  const oldest = writes.at(-MIRROR_LIMIT)
  if (oldest !== undefined && now - oldest < HISTORY_WINDOW_MS) return
  const stored = viewOf(loadQuery(location.search))
  if (isNavigation(stored, view)) return
  const url = serializeFilters(location.href, view)
  if (url === location.href) return
  const evidenceOrigin: unknown = history.state?.evidenceOrigin
  replaceEntry(typeof evidenceOrigin === "string" ? { evidenceOrigin } : null, url)
  writes.push(now)
  if (writes.length > MIRROR_LIMIT) writes.shift()
}

function rememberOrigin(evidenceOrigin: View): void {
  const origin = serializeQuery(queryOf(evidenceOrigin))
  if (history.state?.evidenceOrigin !== origin) {
    replaceEntry({ ...history.state, evidenceOrigin: origin })
  }
}

function rememberCurrentOrigin(query: Query, origin: View): void {
  if (query.evidence && serializeQuery(loadQuery(location.search)) === serializeQuery(query)) rememberOrigin(origin)
}

function saveEntry(entries: Map<string, View>, origin: View): void {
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
  const latestWrite = useRef<symbol | null>(null)
  const origins = useRef(new Map<string, View>())

  useEffect(() => {
    function restoreOrigin() {
      latestWrite.current = null
      const origin: unknown = history.state?.evidenceOrigin
      const key = window.navigation?.currentEntry?.key
      const saved = key ? origins.current.get(key) : undefined
      setEvidenceOrigin(typeof origin === "string" ? viewOf(loadQuery(origin)) : (saved ?? null))
    }
    restoreOrigin()
    window.addEventListener("popstate", restoreOrigin)
    return () => {
      latestWrite.current = null
      window.removeEventListener("popstate", restoreOrigin)
    }
  }, [])

  useEffect(() => {
    if (!pending && evidenceOrigin) rememberCurrentOrigin(query, evidenceOrigin)
  }, [pending, query, evidenceOrigin])

  const update: UpdateView = (changes) => {
    const navigate = isNavigation(view, { ...view, ...changes })
    const shallow = !pending && isShallowUpdate(changes)
    if (navigate && view.evidence && evidenceOrigin && loadQuery(location.search).evidence) {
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
    const token = Symbol()
    latestWrite.current = token
    void written
      .catch(() => null)
      .then((params) => {
        if (params && shallow && evidenceOrigin && latestWrite.current === token) rememberCurrentOrigin(loadQuery(params), evidenceOrigin)
      })
  }

  return <ViewContext value={{ view, radar: radarSelection(view, markets), update, pending, evidenceOrigin }}>{children}</ViewContext>
}

function useView(): ViewContextValue {
  const context = use(ViewContext)
  if (!context) throw new Error("useView requires a ViewProvider")
  return context
}
