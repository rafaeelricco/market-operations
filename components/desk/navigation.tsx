/*
Desk navigation includes the side rail, header, reporting filters and evidence return button.
The rail scrolls to the top when the drawer opens. Desk keeps the overlay state and restores focus.
The copy button uses the current view, including edits that are still waiting for the URL to change.
*/

export { type DeskControls, Navigation, DeskHeader, PageHead }

import { useEffect, useRef, useSyncExternalStore, type MouseEventHandler, type ReactNode, type RefObject } from "react"
import type { PanelTab } from "@desk/panel"
import { linkToView } from "@desk/query"
import { crumbsOf, placeOfValue, placeValueOf, productOfValue, scopeLineOf, titleOf, type Section, type Surface, type SurfaceEvent } from "@desk/surface"
import { useView, type UpdateView } from "@desk/use-view"
import { marketsOf, placeNameOf, productsOf, regionsOf, type Catalog } from "@domain/catalog"
import { formatPeriod } from "@domain/format"
import { PERIODS, isPeriod } from "@domain/ids"
import { MODES, type Mode, type Place, type View } from "@domain/view"
import { BellRing, CalendarDays, ChatRoundLine, Check, ChevronRight, DataTable, Flag, Globe, Grid, Home, Layers, Link, Menu, Package, Radar, Search, Undo, X } from "@ui/icons"
import { Kbd } from "@ui/kbd"
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@ui/native-select"
import { ScrollArea } from "@ui/scroll-area"
import { Toggle } from "@ui/toggle"
import { useCopy } from "@ui/use-copy"
import { dialogTrigger } from "@ui/use-dialog"
import { cn } from "@ui/utils"

const modeLabel = (mode: Mode): string => (mode === "executive" ? "Executive" : "Analyst")
const PERIODS_NEWEST_FIRST = [...PERIODS].reverse()

const NAV_LABEL = "truncate md:sr-only desk:not-sr-only"
const iconButton = "inline-grid size-8 flex-none place-items-center rounded-control text-ink-2 transition-colors hover:bg-hover hover:text-ink [&_svg]:size-4.5"
const button =
  "inline-flex h-8 flex-none items-center justify-center gap-2 rounded-control bg-surface px-3 font-medium whitespace-nowrap text-ink inset-ring inset-ring-line-strong transition-colors hover:bg-surface-2 [&_svg]:text-ink-2"
const badgeClass = "inline-grid h-4.5 min-w-5 place-items-center rounded-chip bg-selected px-1 text-xs font-semibold text-ink-2"

const subscribeNever = (): (() => void) => () => {}
function useModifierKey(): string {
  return useSyncExternalStore(
    subscribeNever,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl"),
    () => "Ctrl"
  )
}

type DeskControls = {
  phone: boolean
  surface: Surface
  send(event: SurfaceEvent): void
  panelId: string
  attention: number
}

function Navigation({
  controls,
  nav,
  floatingPanelOpen,
  activeTab,
  alertCount,
  jump,
  togglePanel,
}: {
  controls: DeskControls
  nav: RefObject<HTMLElement | null>
  floatingPanelOpen: boolean
  activeTab: PanelTab | null
  alertCount: number
  jump(section: Section): void
  togglePanel(next: PanelTab): void
}) {
  const { phone, surface, send, panelId, attention } = controls
  const drawerOpen = surface === "drawer"
  const viewport = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (drawerOpen && viewport.current) viewport.current.scrollTop = 0
  }, [drawerOpen])
  return (
    <>
      {(drawerOpen || surface === "panel") && (
        <div
          aria-hidden="true"
          onClick={() => send({ type: "escape" })}
          className={cn("desk-overlay fixed inset-0 z-30 bg-ink/24 transition-opacity motion-reduce:transition-none starting:opacity-0", drawerOpen ? "md:hidden" : "rail:hidden")}
        />
      )}

      <aside
        ref={nav}
        tabIndex={-1}
        aria-label="Main navigation"
        inert={(phone && !drawerOpen) || floatingPanelOpen}
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-70 max-w-5/6 flex-none flex-col bg-canvas shadow-floating",
          "desk-overlay ease-desk motion-reduce:transition-none",
          drawerOpen ? "visible translate-x-0 transition-[translate] duration-260" : "invisible -translate-x-full transition-[translate,visibility] duration-160",
          "md:visible md:static md:z-auto md:w-15 md:max-w-none md:translate-x-0 md:shadow-none desk:w-52"
        )}
      >
        <ScrollArea className="flex-1" viewportProps={{ ref: viewport, tabIndex: -1 }} contentClassName="flex min-h-full flex-col gap-0.5 px-2 py-3">
          <div className="mb-2 flex h-10 flex-none items-center gap-2 pl-2 md:justify-center md:pl-0 desk:justify-start desk:pl-2">
            <BrandMark />
            <span className={cn(NAV_LABEL, "flex-1 font-display text-sm font-semibold tracking-tight")}>Market Operations</span>
            <button type="button" aria-label="Close navigation" onClick={() => send({ type: "closed", surface: "drawer" })} className={cn(iconButton, "md:hidden")}>
              <X aria-hidden />
            </button>
          </div>
          <SearchButton onOpen={() => send({ type: "open", surface: "command" })} />
          <NavGroup label="Workspace">
            <NavItem icon={<Home size={16} aria-hidden />} label="Overview" onClick={() => jump("overview")} />
            <NavItem icon={<Globe size={16} aria-hidden />} label="Markets" onClick={() => jump("markets")} />
            <NavItem icon={<Package size={16} aria-hidden />} label="Products" onClick={() => jump("products")} />
            <NavItem icon={<Radar size={16} aria-hidden />} label="Comparisons" onClick={() => jump("comparisons")} />
          </NavGroup>
          <NavGroup label="Monitor">
            <NavItem
              icon={<Flag size={16} aria-hidden />}
              label="Attention"
              badge={attention}
              controls={panelId}
              pressed={activeTab === "attention"}
              onClick={dialogTrigger(() => togglePanel("attention"))}
            />
            <NavItem icon={<BellRing size={16} aria-hidden />} label="Alerts" badge={alertCount} onClick={dialogTrigger(() => send({ type: "open", surface: "alerts" }))} />
            <NavItem icon={<ChatRoundLine size={16} aria-hidden />} label="Copilot" controls={panelId} pressed={activeTab === "copilot"} onClick={dialogTrigger(() => togglePanel("copilot"))} />
          </NavGroup>
          <div className="mt-auto flex items-center gap-2 border-t px-1 pt-3 md:justify-center md:px-0 desk:justify-start desk:px-1">
            <span aria-hidden="true" className="grid size-7 flex-none place-items-center rounded-full bg-graphite text-white">
              <Grid size={14} />
            </span>
            <span className={cn(NAV_LABEL, "min-w-0 leading-tight")}>
              <span className="block truncate font-medium">Market Operations</span>
              <span className="block truncate text-xs text-muted">Sales workspace</span>
            </span>
          </div>
        </ScrollArea>
      </aside>
    </>
  )
}

function BrandMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={24} height={24} className="flex-none">
      <rect width={24} height={24} rx={7} className="fill-action" />
      <rect x={6} y={12} width={3} height={6} rx={1.5} className="fill-surface/55" />
      <rect x={10.5} y={9} width={3} height={9} rx={1.5} className="fill-surface/80" />
      <rect x={15} y={6} width={3} height={12} rx={1.5} className="fill-lime" />
    </svg>
  )
}

function DeskHeader({
  controls,
  catalog,
  view,
  update,
  panelShown,
  panelTrigger,
  onOpenPanel,
}: {
  controls: DeskControls
  catalog: Catalog
  view: View
  update: UpdateView
  panelShown: boolean
  panelTrigger: RefObject<HTMLButtonElement | null>
  onOpenPanel(): void
}) {
  const { phone, send, panelId, attention } = controls
  return (
    <header className="flex h-14 min-w-0 flex-none items-center gap-1 border-b px-2 md:gap-3 md:pr-3 md:pl-6">
      <button type="button" tabIndex={0} aria-label="Open navigation" onClick={dialogTrigger(() => send({ type: "open", surface: "drawer" }))} className={cn(iconButton, "md:hidden")}>
        <Menu aria-hidden />
      </button>
      <Crumbs view={view} catalog={catalog} onPlace={(place) => update({ place, product: null, evidence: false })} />
      <div className="ml-auto flex flex-none items-center gap-1 md:gap-2">
        <Toggle
          label="Dashboard mode"
          values={MODES}
          value={view.mode}
          onChange={(mode) => update({ mode })}
          labelOf={modeLabel}
          iconOnly={phone}
          icon={(mode) => (mode === "executive" ? <Grid size={16} aria-hidden /> : <DataTable size={16} aria-hidden />)}
        />
        <CopyLink />
        <button
          ref={panelTrigger}
          type="button"
          aria-controls={panelId}
          aria-expanded="false"
          data-tip="Open panel"
          aria-label={`Open panel, Copilot ${attention} markets need attention`}
          onClick={dialogTrigger(onOpenPanel)}
          className={cn(button, "max-md:px-2", panelShown && "invisible rail:hidden")}
        >
          <ChatRoundLine size={16} aria-hidden />
          <span className="max-md:hidden">Copilot</span>{" "}
          <span className={badgeClass} aria-hidden>
            {attention}
          </span>
        </button>
      </div>
    </header>
  )
}

function SearchButton({ onOpen }: { onOpen: () => void }) {
  const modifier = useModifierKey()
  return (
    <button
      type="button"
      onClick={dialogTrigger(onOpen)}
      aria-keyshortcuts="Meta+K Control+K"
      data-tip="Search"
      data-tip-key={`${modifier} K`}
      className={cn(
        "mb-2 flex h-8 flex-none items-center gap-2 rounded-control bg-surface pr-1 pl-3 text-muted inset-ring inset-ring-line transition-shadow hover:inset-ring-line-strong",
        "md:justify-center md:px-0 desk:justify-start desk:pr-1 desk:pl-3"
      )}
    >
      <Search size={16} aria-hidden />
      <span className={NAV_LABEL}>Search</span>
      <span aria-hidden="true" className="ml-auto flex gap-0.5 md:hidden desk:flex">
        <Kbd className="rounded-sm">{modifier}</Kbd>
        <Kbd className="rounded-sm">K</Kbd>
      </span>
    </button>
  )
}

function NavGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className="grid gap-0.5 md:mt-2 md:border-t md:pt-2 desk:mt-0 desk:border-t-0 desk:pt-0">
      <p className="px-3 pt-3 pb-1 text-xs font-medium whitespace-nowrap text-muted md:hidden desk:block">{label}</p>
      {children}
    </nav>
  )
}

function NavItem({
  icon,
  label,
  badge = 0,
  pressed,
  controls,
  onClick,
}: {
  icon: ReactNode
  label: string
  badge?: number
  pressed?: boolean
  controls?: string
  onClick: MouseEventHandler<HTMLButtonElement>
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-controls={controls}
      data-tip={label}
      onClick={onClick}
      className={cn(
        "relative flex h-8 w-full items-center gap-2 rounded-control pr-2 pl-3 font-medium whitespace-nowrap transition-colors hover:bg-hover hover:text-ink [&_svg]:transition-colors hover:[&_svg]:text-ink",
        "md:justify-center md:px-0 desk:justify-start desk:pr-2 desk:pl-3",
        pressed ? "text-ink [&_svg]:text-ink" : "text-ink-2 [&_svg]:text-muted"
      )}
    >
      {icon}
      <span className={NAV_LABEL}>{label}</span>
      {badge > 0 && <span className={cn(badgeClass, "ml-auto md:absolute md:top-0.5 md:right-0.5 md:h-4 md:min-w-4 md:px-0.5 desk:static desk:h-4.5 desk:min-w-5 desk:px-1")}>{badge}</span>}
    </button>
  )
}

function Crumbs({ view, catalog, onPlace }: { view: View; catalog: Catalog; onPlace: (place: Place) => void }) {
  const crumbs = crumbsOf(view, catalog)
  return (
    <nav aria-label="Drill path" className="@container/path min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1 whitespace-nowrap text-muted">
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1
          return (
            <li
              key={`${crumb.type}-${crumb.label}`}
              className={cn("flex items-center gap-1", last ? "min-w-0" : "flex-none", !last && (i === crumbs.length - 2 ? "@max-[15rem]/path:hidden" : "@max-[26rem]/path:hidden"))}
            >
              {crumb.type === "link" ?
                <button type="button" onClick={() => onPlace(crumb.place)} className="h-7 rounded-chip px-2 text-ink-2 transition-colors hover:bg-hover hover:text-ink">
                  {crumb.label}
                </button>
              : <span aria-current="page" className="truncate px-1 font-medium text-ink md:px-2">
                  {crumb.label}
                </span>
              }
              {!last && <ChevronRight size={14} aria-hidden className="flex-none text-line-strong" />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

function CopyLink() {
  const { view } = useView()
  const { status, copy, reset } = useCopy()
  useEffect(() => {
    if (status !== "failed") return
    const timer = window.setTimeout(reset, 4000)
    return () => window.clearTimeout(timer)
  }, [status, reset])
  const message = {
    idle: "",
    copying: "Copying link…",
    copied: "Link copied",
    failed: "Could not copy link",
  }[status]
  return (
    <div className="relative">
      <button
        type="button"
        tabIndex={0}
        aria-label="Copy link to this view"
        data-tip={status === "failed" ? undefined : message || "Copy link to this view"}
        onClick={() => copy(linkToView(window.location.href, view))}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") reset()
        }}
        onBlur={reset}
        className={iconButton}
      >
        {status === "copied" ?
          <Check aria-hidden />
        : <Link aria-hidden />}
      </button>
      <span
        role="status"
        className={
          status === "failed" ?
            "pointer-events-none absolute top-full right-0 z-20 mt-2 rounded-control bg-action px-2 py-1 text-xs font-medium whitespace-nowrap text-white shadow-floating"
          : "sr-only"
        }
      >
        {message}
      </span>
    </div>
  )
}

function PageHead({
  view,
  catalog,
  evidenceOrigin,
  onBack,
  onChange,
  onSetAlert,
}: {
  view: View
  catalog: Catalog
  evidenceOrigin: View | null
  onBack: () => void
  onChange: UpdateView
  onSetAlert: () => void
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-x-5 gap-y-3 @min-[720px]/main:items-end">
      <div className="min-w-0">
        <h1 tabIndex={-1} className="w-fit max-w-full rounded-chip font-display text-2xl leading-tight font-medium tracking-tight @min-[480px]/main:text-3xl">
          {titleOf(view, catalog)}
        </h1>
        <p className="mt-1 text-muted">{scopeLineOf(view, catalog)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {view.evidence && (
          <button type="button" tabIndex={0} onClick={onBack} className={cn(button, "[&_svg]:text-ink")}>
            <Undo size={16} aria-hidden />
            Back to {placeNameOf((evidenceOrigin ?? view).place, catalog)}
          </button>
        )}
        <NativeSelect
          aria-label="Region or market"
          icon={<Globe />}
          value={placeValueOf(view.place)}
          onChange={(event) =>
            onChange({
              place: placeOfValue(event.target.value),
              evidence: false,
            })
          }
        >
          <NativeSelectOption value="">All markets</NativeSelectOption>
          <NativeSelectOptGroup label="Regions">
            {regionsOf(catalog).map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelectOptGroup>
          <NativeSelectOptGroup label="Markets">
            {marketsOf(catalog).map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelectOptGroup>
        </NativeSelect>
        <NativeSelect aria-label="Product" icon={<Layers />} value={view.product ?? ""} onChange={(event) => onChange({ product: productOfValue(event.target.value) })}>
          <NativeSelectOption value="">All products</NativeSelectOption>
          {productsOf(catalog).map(({ id, name }) => (
            <NativeSelectOption key={id} value={id}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Reporting month"
          icon={<CalendarDays />}
          value={view.period}
          onChange={(event) => {
            const period = event.target.value
            if (isPeriod(period)) onChange({ period })
          }}
        >
          {PERIODS_NEWEST_FIRST.map((period) => (
            <NativeSelectOption key={period} value={period}>
              {formatPeriod(period)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {!view.evidence && (
          <button
            type="button"
            onClick={dialogTrigger(onSetAlert)}
            className="inline-flex h-8 flex-none items-center gap-2 rounded-control bg-action px-3 font-medium whitespace-nowrap text-white transition-colors hover:bg-graphite [&_svg]:text-lime"
          >
            <BellRing size={16} aria-hidden />
            Set alert
          </button>
        )}
      </div>
    </div>
  )
}
