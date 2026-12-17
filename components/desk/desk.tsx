/*
The Desk owns overlays, saved alerts and the conversation across server-rendered board changes.
The panel docks beside the board or floats over it. Navigation requests changes through Desk callbacks.

    inspect(scope, source)
        |-- 1. remember the previous view and source button
        |-- 2. open the cited scope and close a floating panel
        +--> 3. focus the record after the board renders

Back restores the filters and focuses the source or, if it is hidden, the dashboard heading.
Queued jumps belong to the requested mode. A new mode or record cancels the jump before focus moves.
Cancel obsolete destinations during the commit, before a new interaction can queue a jump.
Move focus later so a closing overlay has already returned focus to its opener.
The phone and floating queries match the md and rail breakpoints. The server assumes a docked panel.
Read the live breakpoint when opening a panel before the initial media subscriptions have run.
The board reserves the docked panel's width, so a first paint that arrives before the panel does not reflow.
Keep the opener through overlay handoffs and use the panel trigger if resizing hides it.
The first two explicit tab stops also support plain Tab in WebKit. A skip does not change the URL.
*/

"use client"

export { Desk }

import { useCallback, useEffect, useId, useLayoutEffect, useReducer, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode, type RefObject } from "react"
import { AlertSheet } from "@desk/alerts/alert-sheet"
import { CommandMenu } from "@desk/command-menu"
import { useCopilot } from "@desk/copilot/use-copilot"
import { isMarketControl, mapFocusTarget } from "@desk/map/focus"
import { DeskHeader, Navigation, PageHead, type DeskControls } from "@desk/navigation"
import { Panel, type PanelTab } from "@desk/panel"
import { NO_SURFACE, announcementOf, isCommandShortcut, isPanelShown, sectionId, surfaceStep, type Section, type Surface } from "@desk/surface"
import { useView } from "@desk/use-view"
import type { AlertRule } from "@domain/alerts"
import { attentionMarketsOf, type Catalog, type MarketSnapshot } from "@domain/catalog"
import { CURRENCY, count, formatPeriodLong } from "@domain/format"
import { LATEST_PERIOD, MARKET_IDS, PERIODS, PRODUCT_IDS } from "@domain/ids"
import { sameScope, type Mode, type Scope, type View } from "@domain/view"
import { ScrollArea } from "@ui/scroll-area"
import { Tooltips } from "@ui/tooltip"
import { cn } from "@ui/utils"

const COVERAGE = `${formatPeriodLong(PERIODS[0])} – ${formatPeriodLong(LATEST_PERIOD)} · ${count(MARKET_IDS.length * PRODUCT_IDS.length * PERIODS.length)} market-product months`

const PHONE = "(width < 48rem)"
const FLOATING = "(width < 68.75rem)"
const skipButton = "absolute -top-full left-3 z-50 rounded-control bg-action px-3 py-2 font-medium text-surface shadow-floating focus:top-3"

function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener("change", onChange)
      return () => list.removeEventListener("change", onChange)
    },
    [query]
  )
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  )
}

function useOverlayFocus(
  surface: Surface,
  modal: boolean,
  activeTab: PanelTab | null
): {
  nav: RefObject<HTMLElement | null>
  panel: RefObject<HTMLDivElement | null>
  panelTrigger: RefObject<HTMLButtonElement | null>
  requestComposerFocus(opener: HTMLButtonElement): void
} {
  const panel = useRef<HTMLDivElement>(null)
  const nav = useRef<HTMLElement>(null)
  const panelTrigger = useRef<HTMLButtonElement>(null)
  const pendingComposerOpener = useRef<HTMLButtonElement>(null)
  const wasModal = useRef(false)
  const target =
    surface === "panel" ? panel
    : surface === "drawer" ? nav
    : null

  const open = target !== null
  useEffect(() => {
    if (!open) return
    const opener = pendingComposerOpener.current ?? document.activeElement
    const fallback = panelTrigger.current
    return () => {
      if (!wasModal.current) return
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
      if (document.activeElement !== opener) fallback?.focus({ preventScroll: true })
    }
  }, [open])

  useEffect(() => {
    wasModal.current = modal
    if (modal && !pendingComposerOpener.current) target?.current?.focus({ preventScroll: true })
  }, [target, modal])

  useEffect(() => {
    if (activeTab !== "copilot" || !pendingComposerOpener.current) return
    pendingComposerOpener.current = null
    focusComposer()
  }, [activeTab])

  function focusComposer() {
    panel.current?.querySelector("textarea")?.focus({ preventScroll: true })
  }
  function requestComposerFocus(opener: HTMLButtonElement) {
    if (activeTab === "copilot") focusComposer()
    else pendingComposerOpener.current = opener
  }

  return { nav, panel, panelTrigger, requestComposerFocus }
}

type RecordSource = { scope: Scope; button: HTMLButtonElement }
type Destination = { section: Section; mode: Mode } | { record: Scope } | { source: HTMLButtonElement | undefined }

function superseded(destination: Destination, view: View): boolean {
  if ("section" in destination) return view.evidence || view.mode !== destination.mode
  if ("record" in destination) return !view.evidence || !sameScope(view, destination.record)
  return view.evidence
}

function revealDestination(main: HTMLElement, destination: Destination, recordScope: Scope | null): boolean {
  if ("section" in destination) return !recordScope && revealSection(main, destination.section)
  if ("record" in destination) {
    if (!recordScope || !sameScope(recordScope, destination.record)) return false
    return revealSection(main, "record")
  }
  if (recordScope) return false
  const { source } = destination
  source?.focus()
  if (document.activeElement === source) return true
  return revealSection(main, "overview")
}

function restoreCountry(main: HTMLElement, previous: Element | null): void {
  if (!previous || previous.isConnected || document.activeElement !== document.body) return
  mapFocusTarget(main)?.focus()
}

function revealSection(main: HTMLElement, section: Section | "record"): boolean {
  const target = section === "overview" ? main.querySelector("h1") : main.querySelector(`#${sectionId(section)} h2`)
  if (!(target instanceof HTMLElement)) return false
  const frame = target.closest("section") ?? target
  const top = section === "overview" || section === "record" ? 0 : main.scrollTop + frame.getBoundingClientRect().top - main.getBoundingClientRect().top - 16
  main.scrollTo({
    top,
    behavior: "instant",
  })
  target.focus({ preventScroll: section !== "record" })
  return true
}

function Desk({ catalog, snapshots, failSaves, recordScope, children }: { catalog: Catalog; snapshots: MarketSnapshot[]; failSaves: boolean; recordScope: Scope | null; children: ReactNode }) {
  const { view, update, pending, evidenceOrigin } = useView()
  const copilot = useCopilot(catalog, view)

  const [surface, send] = useReducer(surfaceStep, NO_SURFACE)
  const [docked, setDocked] = useState(true)
  const [tab, setTab] = useState<PanelTab>("attention")
  const [alerts, setAlerts] = useState<AlertRule[]>([])

  const phone = useMediaQuery(PHONE)
  const floating = useMediaQuery(FLOATING)
  const main = useRef<HTMLElement>(null)
  const pendingSection = useRef<Destination | null>(null)
  const recordSources = useRef<RecordSource[]>([])
  const focusedCountry = useRef<Element | null>(null)
  const panelId = useId()

  const activeTab = isPanelShown(surface, docked, floating) ? tab : null
  const controls: DeskControls = {
    phone,
    surface,
    send,
    panelId,
    attention: attentionMarketsOf(catalog, snapshots).length,
  }
  const drawerOpen = surface === "drawer"
  const mobileDrawerOpen = phone && drawerOpen
  const floatingPanelOpen = floating && surface === "panel"
  const boardInert = mobileDrawerOpen || floatingPanelOpen
  const overlayOpen = boardInert || surface === "alerts" || surface === "command"

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!isCommandShortcut(event)) return
      event.preventDefault()
      send({ type: "shortcut" })
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [])

  const { nav, panel, panelTrigger, requestComposerFocus } = useOverlayFocus(surface, boardInert, activeTab)

  useLayoutEffect(() => {
    if (pendingSection.current && superseded(pendingSection.current, view)) pendingSection.current = null
  }, [view])

  useEffect(() => {
    if (pending || overlayOpen || !main.current) return
    if (!pendingSection.current) {
      restoreCountry(main.current, focusedCountry.current)
      return
    }
    if (revealDestination(main.current, pendingSection.current, recordScope)) {
      pendingSection.current = null
    }
  }, [pending, overlayOpen, children, recordScope, view])

  function openPanel(next: PanelTab) {
    setTab(next)
    if (window.matchMedia(FLOATING).matches) send({ type: "open", surface: "panel" })
    else setDocked(true)
  }
  function closePanel() {
    send({ type: "closed", surface: "panel" })
    if (!floating) setDocked(false)
  }
  function togglePanel(next: PanelTab) {
    if (activeTab === next) closePanel()
    else openPanel(next)
  }
  function skipToDashboard() {
    pendingSection.current = null
    if (main.current) revealSection(main.current, "overview")
  }
  function skipToCopilot(opener: HTMLButtonElement) {
    pendingSection.current = null
    requestComposerFocus(opener)
    openPanel("copilot")
  }
  function ask(question: string) {
    openPanel("copilot")
    if (question) copilot.ask(question)
  }
  function inspect(scope: Scope, source: HTMLButtonElement) {
    const previous = view.evidence ? recordSources.current : []
    recordSources.current = [{ scope, button: source }, ...previous.filter((item) => item.button.isConnected && !sameScope(item.scope, scope))]
    if (!floating && recordScope && sameScope(recordScope, scope) && sameScope(view, scope) && main.current) {
      revealSection(main.current, "record")
      return
    }
    pendingSection.current = { record: scope }
    update({
      place: scope.place,
      product: scope.product,
      period: scope.period,
      evidence: true,
    })
    if (floating) send({ type: "closed", surface: "panel" })
  }
  function back() {
    const match = recordSources.current.find((item) => sameScope(item.scope, view))
    pendingSection.current = { source: match?.button }
    update(evidenceOrigin ? { ...evidenceOrigin, mode: view.mode, evidence: false } : { evidence: false })
  }
  function jump(section: Section) {
    const mode = section === "comparisons" ? "analyst" : view.mode
    const changeBoard = mode !== view.mode || view.evidence
    if (drawerOpen || changeBoard || pending) {
      pendingSection.current = { section, mode }
      send({ type: "closed", surface: "drawer" })
      if (changeBoard) update({ mode, evidence: false })
    } else if (main.current) {
      pendingSection.current = null
      revealSection(main.current, section)
    }
  }
  function closeOnEscape(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return
    if (surface === "drawer" || floatingPanelOpen) send({ type: "escape" })
  }

  return (
    <div
      onPointerDownCapture={(event) => {
        event.currentTarget.dataset.input = "pointer"
      }}
      onKeyDownCapture={(event) => {
        event.currentTarget.dataset.input = "keyboard"
      }}
      onKeyDown={closeOnEscape}
      className="relative flex h-dvh w-full min-w-0 overflow-clip bg-canvas"
    >
      <button type="button" tabIndex={0} inert={overlayOpen} className={skipButton} onClick={skipToDashboard}>
        Skip to dashboard
      </button>
      <button type="button" tabIndex={0} inert={overlayOpen} className={skipButton} aria-controls={panelId} onClick={(event) => skipToCopilot(event.currentTarget)}>
        Skip to Copilot
      </button>

      <Navigation controls={controls} nav={nav} floatingPanelOpen={floatingPanelOpen} activeTab={activeTab} alertCount={alerts.length} jump={jump} togglePanel={togglePanel} />

      <div inert={boardInert} className={cn("flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface", "md:my-2 md:mr-2 md:rounded-frame md:shadow-ring", docked && "rail:mr-88")}>
        <DeskHeader controls={controls} catalog={catalog} view={view} update={update} panelShown={activeTab !== null} panelTrigger={panelTrigger} onOpenPanel={() => openPanel(tab)} />

        <ScrollArea
          className="flex-1"
          viewportProps={{
            render: (
              <main
                ref={main}
                aria-busy={pending}
                onFocusCapture={(event) => {
                  focusedCountry.current = isMarketControl(event.target) ? event.target : null
                }}
              />
            ),
            tabIndex: -1,
          }}
          viewportClassName="@container/main relative scroll-pt-4 px-3 pt-4 pb-5 md:px-6 md:pt-6"
        >
          <PageHead view={view} catalog={catalog} evidenceOrigin={evidenceOrigin} onBack={back} onChange={update} onSetAlert={() => send({ type: "open", surface: "alerts" })} />
          <div className={cn("grid gap-(--board-gap) transition-opacity [--board-gap:8px] @min-[480px]/main:[--board-gap:12px]", pending && "opacity-60 delay-150")}>{children}</div>
          <footer className="mt-5 flex flex-wrap justify-between gap-3 border-t pt-3 text-xs text-muted">
            <span>Monthly sales records · {CURRENCY}</span>
            <span>{COVERAGE}</span>
          </footer>
        </ScrollArea>
      </div>

      <div
        ref={panel}
        tabIndex={-1}
        id={panelId}
        role={floatingPanelOpen ? "dialog" : undefined}
        aria-modal={floatingPanelOpen || undefined}
        aria-label={floatingPanelOpen ? "Attention and copilot" : undefined}
        className={cn(
          "fixed inset-0 z-40 min-h-0 min-w-0 md:inset-y-2 md:right-2 md:left-auto md:w-95 md:rounded-frame md:shadow-floating",
          surface === "panel" ? "flex" : "hidden",
          "rail:z-auto rail:w-84 rail:shadow-none",
          docked ? "rail:flex" : "rail:hidden"
        )}
      >
        <Panel
          floating={floating}
          catalog={catalog}
          snapshots={snapshots}
          alerts={alerts}
          copilot={copilot}
          tab={tab}
          onTabChange={setTab}
          onClose={closePanel}
          onInspect={inspect}
          onOpenAlerts={() => send({ type: "open", surface: "alerts" })}
        />
      </div>

      {surface === "alerts" && (
        <AlertSheet
          catalog={catalog}
          snapshots={snapshots}
          place={view.place}
          saved={alerts}
          onSaved={(rule) => setAlerts((rules) => [...rules, rule])}
          onRemoved={(id) => setAlerts((rules) => rules.filter((rule) => rule.id !== id))}
          failSaves={failSaves}
          onClose={() => send({ type: "closed", surface: "alerts" })}
        />
      )}
      {surface === "command" && (
        <CommandMenu catalog={catalog} snapshots={snapshots} onClose={() => send({ type: "closed", surface: "command" })} onAsk={ask} onOpenAlerts={() => send({ type: "open", surface: "alerts" })} />
      )}
      <p role="status" className="sr-only">
        {announcementOf(view, catalog)}
      </p>
      <Tooltips />
    </div>
  )
}
