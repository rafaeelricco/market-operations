/*
The interactive shell around the server-rendered board.

The shell owns overlays, panel visibility, saved alerts and the conversation across view changes.
The panel can dock alongside the board or float as the active overlay.

    inspect(scope, source)
        |-- 1. remember the previous view and source button
        |-- 2. open the cited scope and close a floating panel
        +--> 3. focus the record after the board renders

Back restores the filters and focuses the source or, if it is hidden, the dashboard heading.
*/

"use client";

export { Desk };

import { ScrollArea } from "@ui/scroll-area";
import { linkToView } from "@desk/query";
import {
  useCallback,
  useEffect,
  useId,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { AlertSheet } from "@desk/alerts";
import { CommandMenu } from "@desk/command";
import { BrandMark } from "@desk/frame";
import { Panel, type PanelTab } from "@desk/panel";
import { useCopilot } from "@desk/use-copilot";
import { useView, type UpdateView } from "@desk/use-view";
import {
  BellRing,
  CalendarDays,
  ChatRoundLine,
  Check,
  ChevronRight,
  DataTable,
  Flag,
  Globe,
  Grid,
  Home,
  Layers,
  Link,
  Menu,
  Package,
  Radar,
  Search,
  Undo,
  X,
} from "@ui/icons";
import { Kbd, isCommandShortcut } from "@ui/kbd";
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "@ui/native-select";
import { Toggle } from "@ui/toggle";
import { useCopy } from "@ui/use-copy";
import { Tooltips } from "@ui/tooltip";
import type { AlertRule } from "@domain/alerts";
import {
  attentionMarketsOf,
  placeNameOf,
  type Catalog,
  type MarketSnapshot,
} from "@domain/catalog";
import { count, formatPeriod, formatPeriodLong } from "@domain/format";
import {
  LATEST_PERIOD,
  MARKET_IDS,
  PERIODS,
  PRODUCT_IDS,
  REGION_IDS,
  isPeriod,
} from "@domain/ids";
import {
  NO_SURFACE,
  announcementOf,
  crumbsOf,
  isPanelShown,
  placeOfValue,
  placeValueOf,
  productOfValue,
  scopeLineOf,
  sectionId,
  surfaceStep,
  titleOf,
  type Section,
  type Surface,
  type SurfaceEvent,
} from "@desk/surface";
import {
  MODES,
  sameScope,
  type Mode,
  type Place,
  type Scope,
  type View,
} from "@domain/view";
import { cn } from "@ui/utils";

const modeLabel = (mode: Mode): string =>
  mode === "executive" ? "Executive" : "Analyst";
const PERIODS_NEWEST_FIRST = [...PERIODS].reverse();
const COVERAGE = `${formatPeriodLong(PERIODS[0])} – ${formatPeriodLong(LATEST_PERIOD)} · ${count(
  MARKET_IDS.length * PRODUCT_IDS.length * PERIODS.length,
)} market-product months`;

const PHONE = "(max-width: 767.98px)";
const FLOATING = "(max-width: 1099.98px)";

const NAV_LABEL = "truncate md:sr-only desk:not-sr-only";
const iconButton =
  "inline-grid size-8 flex-none place-items-center rounded-control text-ink-2 transition-colors hover:bg-hover hover:text-ink [&_svg]:size-4.5";
const button =
  "inline-flex h-8 flex-none items-center justify-center gap-2 rounded-control bg-surface px-3 font-medium whitespace-nowrap text-ink inset-ring inset-ring-line-strong transition-colors hover:bg-surface-2 [&_svg]:text-ink-2";
const badgeClass =
  "inline-grid h-4.5 min-w-5 place-items-center rounded-chip bg-selected px-1 text-xs font-semibold text-ink-2";

function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

const subscribeNever = () => () => {};
function useModifierKey(): string {
  return useSyncExternalStore(
    subscribeNever,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl"),
    () => "Ctrl",
  );
}

function useOverlayFocus(drawerOpen: boolean, panelOpen: boolean) {
  const panel = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const target = panelOpen ? panel : drawerOpen ? nav : null;

  // A drawer can hand off directly to the panel. Keep the original opener
  // until the last overlay closes and the board is no longer inert.
  const open = target !== null;
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    target?.current?.focus({ preventScroll: true });
  }, [target]);

  return { nav, panel };
}

type RecordSource = { scope: Scope; button: HTMLButtonElement };
type Destination =
  Section | { record: Scope } | { source: HTMLButtonElement | undefined };

function superseded(destination: Destination | null, view: View) {
  if (!destination || typeof destination === "string") return false;
  if ("record" in destination)
    return !view.evidence || !sameScope(view, destination.record);
  return view.evidence;
}

function revealDestination(
  main: HTMLElement,
  destination: Destination,
  recordScope: Scope | null,
) {
  if (typeof destination === "string") return revealSection(main, destination);
  if ("record" in destination) {
    if (!recordScope || !sameScope(recordScope, destination.record))
      return false;
    return revealSection(main, "record");
  }
  if (recordScope) return false;
  const { source } = destination;
  source?.focus();
  if (document.activeElement === source) return true;
  return revealSection(main, "overview");
}

function restoreCountry(main: HTMLElement, previous: Element | null) {
  if (
    !previous ||
    previous.isConnected ||
    document.activeElement !== document.body
  )
    return;
  const selected = main.querySelector<SVGPathElement | HTMLButtonElement>(
    '[data-geo-market][aria-pressed="true"]',
  );
  const target =
    selected ??
    main.querySelector<SVGPathElement | HTMLButtonElement>(
      '[data-geo-market][tabindex="0"],button[data-geo-market]',
    );
  target?.focus();
}

function revealSection(main: HTMLElement, section: Section | "record") {
  const target =
    section === "overview"
      ? main.querySelector("h1")
      : main.querySelector(`#${sectionId(section)} h2`);
  if (!(target instanceof HTMLElement)) return false;
  const frame = target.closest("section") ?? target;
  const top =
    section === "overview" || section === "record"
      ? 0
      : main.scrollTop +
        frame.getBoundingClientRect().top -
        main.getBoundingClientRect().top -
        16;
  main.scrollTo({
    top,
    behavior: "instant",
  });
  target.focus({ preventScroll: section !== "record" });
  return true;
}

function Desk({
  catalog,
  snapshots,
  failSaves,
  recordScope,
  children,
}: {
  catalog: Catalog;
  snapshots: MarketSnapshot[];
  failSaves: boolean;
  recordScope: Scope | null;
  children: ReactNode;
}) {
  const { view, update, pending, evidenceOrigin } = useView();
  const copilot = useCopilot(catalog);

  const [surface, send] = useReducer(surfaceStep, NO_SURFACE);
  const [docked, setDocked] = useState(true);
  const [tab, setTab] = useState<PanelTab>("attention");
  const [alerts, setAlerts] = useState<AlertRule[]>([]);

  const phone = useMediaQuery(PHONE);
  const floating = useMediaQuery(FLOATING);
  const main = useRef<HTMLElement>(null);
  const pendingSection = useRef<Destination | null>(null);
  const recordSources = useRef<RecordSource[]>([]);
  const focusedCountry = useRef<Element | null>(null);
  const panelId = useId();

  const activeTab = isPanelShown(surface, docked, floating) ? tab : null;
  const controls: DeskControls = {
    phone,
    surface,
    send,
    panelId,
    attention: attentionMarketsOf(catalog, snapshots).length,
  };
  const drawerOpen = surface === "drawer";
  const mobileDrawerOpen = phone && drawerOpen;
  const floatingPanelOpen = floating && surface === "panel";
  const boardInert = mobileDrawerOpen || floatingPanelOpen;
  const overlayOpen =
    boardInert || surface === "alerts" || surface === "command";

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!isCommandShortcut(event)) return;
      event.preventDefault();
      send({ type: "shortcut" });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const { nav, panel } = useOverlayFocus(mobileDrawerOpen, floatingPanelOpen);

  useEffect(() => {
    if (superseded(pendingSection.current, view)) pendingSection.current = null;
    if (pending || overlayOpen || !main.current) return;
    if (!pendingSection.current) {
      restoreCountry(main.current, focusedCountry.current);
      return;
    }
    if (revealDestination(main.current, pendingSection.current, recordScope)) {
      pendingSection.current = null;
    }
  }, [pending, overlayOpen, children, recordScope, view]);

  function openPanel(next: PanelTab) {
    setTab(next);
    if (floating) send({ type: "open", surface: "panel" });
    else setDocked(true);
  }
  function closePanel() {
    if (floating) send({ type: "closed", surface: "panel" });
    else setDocked(false);
  }
  function togglePanel(next: PanelTab) {
    if (activeTab === next) closePanel();
    else openPanel(next);
  }
  function ask(question: string) {
    openPanel("copilot");
    if (question) copilot.ask(question);
  }
  function inspect(scope: Scope, source: HTMLButtonElement) {
    const previous = view.evidence ? recordSources.current : [];
    recordSources.current = [
      { scope, button: source },
      ...previous.filter(
        (item) => item.button.isConnected && !sameScope(item.scope, scope),
      ),
    ];
    if (
      !floating &&
      recordScope &&
      sameScope(recordScope, scope) &&
      sameScope(view, scope) &&
      main.current
    ) {
      revealSection(main.current, "record");
      return;
    }
    pendingSection.current = { record: scope };
    update({
      place: scope.place,
      product: scope.product,
      period: scope.period,
      evidence: true,
    });
    if (floating) send({ type: "closed", surface: "panel" });
  }
  function back() {
    const match = recordSources.current.find((item) =>
      sameScope(item.scope, view),
    );
    pendingSection.current = { source: match?.button };
    update(
      evidenceOrigin
        ? { ...evidenceOrigin, mode: view.mode, evidence: false }
        : { evidence: false },
    );
  }
  function jump(section: Section) {
    const mode = section === "comparisons" ? "analyst" : view.mode;
    const changeBoard = mode !== view.mode || view.evidence;
    if (drawerOpen || changeBoard || pending) {
      pendingSection.current = section;
      send({ type: "closed", surface: "drawer" });
      if (changeBoard) update({ mode, evidence: false });
    } else if (main.current) {
      revealSection(main.current, section);
    }
  }
  function closeOnEscape(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.key !== "Escape" ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing
    )
      return;
    if (surface === "drawer" || floatingPanelOpen) send({ type: "escape" });
  }

  return (
    <div
      onPointerDownCapture={(event) => {
        event.currentTarget.dataset.input = "pointer";
      }}
      onKeyDownCapture={(event) => {
        event.currentTarget.dataset.input = "keyboard";
      }}
      onKeyDown={closeOnEscape}
      className="relative flex h-dvh w-full min-w-0 overflow-clip bg-canvas"
    >
      <Navigation
        controls={controls}
        nav={nav}
        floatingPanelOpen={floatingPanelOpen}
        activeTab={activeTab}
        alertCount={alerts.length}
        jump={jump}
        togglePanel={togglePanel}
      />

      <div
        inert={boardInert}
        className={cn(
          "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface",
          "md:my-2 md:mr-2 md:rounded-frame md:shadow-ring",
          docked && "rail:mr-0",
        )}
      >
        <DeskHeader
          controls={controls}
          catalog={catalog}
          view={view}
          update={update}
          docked={docked}
          onOpenPanel={() => openPanel(tab)}
        />

        <ScrollArea
          className="flex-1"
          viewportProps={{
            render: (
              <main
                ref={main}
                aria-busy={pending}
                onFocusCapture={(event) => {
                  focusedCountry.current = event.target.hasAttribute(
                    "data-geo-market",
                  )
                    ? event.target
                    : null;
                }}
              />
            ),
            tabIndex: -1,
          }}
          viewportClassName="@container/main relative scroll-pt-4 px-3 pt-4 pb-5 md:px-6 md:pt-6"
        >
          <PageHead
            view={view}
            catalog={catalog}
            evidenceOrigin={evidenceOrigin}
            onBack={back}
            onChange={update}
            onSetAlert={() => send({ type: "open", surface: "alerts" })}
          />
          <div
            className={cn(
              "grid gap-(--board-gap) transition-opacity [--board-gap:8px] @min-[480px]/main:[--board-gap:12px]",
              pending && "opacity-60 delay-150",
            )}
          >
            {children}
          </div>
          <footer className="mt-5 flex flex-wrap justify-between gap-3 border-t pt-3 text-xs text-muted">
            <span>Monthly sales records · USD</span>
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
          "rail:static rail:z-auto rail:my-2 rail:mr-2 rail:ml-2 rail:w-84 rail:flex-none rail:shadow-none",
          docked ? "rail:flex" : "rail:hidden",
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
          onRemoved={(id) =>
            setAlerts((rules) => rules.filter((rule) => rule.id !== id))
          }
          failSaves={failSaves}
          onClose={() => send({ type: "closed", surface: "alerts" })}
        />
      )}
      {surface === "command" && (
        <CommandMenu
          catalog={catalog}
          snapshots={snapshots}
          onClose={() => send({ type: "closed", surface: "command" })}
          onAsk={ask}
          onOpenAlerts={() => send({ type: "open", surface: "alerts" })}
        />
      )}
      <p role="status" className="sr-only">
        {announcementOf(view, catalog)}
      </p>
      <Tooltips />
    </div>
  );
}

type DeskControls = {
  phone: boolean;
  surface: Surface;
  send(event: SurfaceEvent): void;
  panelId: string;
  attention: number;
};

function Navigation({
  controls,
  nav,
  floatingPanelOpen,
  activeTab,
  alertCount,
  jump,
  togglePanel,
}: {
  controls: DeskControls;
  nav: RefObject<HTMLElement | null>;
  floatingPanelOpen: boolean;
  activeTab: PanelTab | null;
  alertCount: number;
  jump(section: Section): void;
  togglePanel(next: PanelTab): void;
}) {
  const { phone, surface, send, panelId, attention } = controls;
  const drawerOpen = surface === "drawer";
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (drawerOpen && viewport.current) viewport.current.scrollTop = 0;
  }, [drawerOpen]);
  return (
    <>
      {(drawerOpen || surface === "panel") && (
        <div
          aria-hidden="true"
          onClick={() => send({ type: "escape" })}
          className={cn(
            "desk-overlay fixed inset-0 z-30 bg-ink/24 transition-opacity starting:opacity-0 motion-reduce:transition-none",
            drawerOpen ? "md:hidden" : "rail:hidden",
          )}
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
          drawerOpen
            ? "visible translate-x-0 transition-[translate] duration-260"
            : "invisible -translate-x-full transition-[translate,visibility] duration-160",
          "md:visible md:static md:z-auto md:w-15 md:max-w-none md:translate-x-0 md:shadow-none desk:w-52",
        )}
      >
        <ScrollArea
          className="flex-1"
          viewportProps={{ ref: viewport, tabIndex: -1 }}
          contentClassName="flex min-h-full flex-col gap-0.5 px-2 py-3"
        >
          <div className="mb-2 flex h-10 flex-none items-center gap-2 pl-2 md:justify-center md:pl-0 desk:justify-start desk:pl-2">
            <BrandMark />
            <span
              className={cn(
                NAV_LABEL,
                "flex-1 font-display text-sm font-semibold tracking-tight",
              )}
            >
              Market Operations
            </span>
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => send({ type: "closed", surface: "drawer" })}
              className={cn(iconButton, "md:hidden")}
            >
              <X aria-hidden />
            </button>
          </div>
          <SearchButton
            onOpen={() => send({ type: "open", surface: "command" })}
          />
          <NavGroup label="Workspace">
            <NavItem
              icon={<Home size={16} aria-hidden />}
              label="Overview"
              onClick={() => jump("overview")}
            />
            <NavItem
              icon={<Globe size={16} aria-hidden />}
              label="Markets"
              onClick={() => jump("markets")}
            />
            <NavItem
              icon={<Package size={16} aria-hidden />}
              label="Products"
              onClick={() => jump("products")}
            />
            <NavItem
              icon={<Radar size={16} aria-hidden />}
              label="Comparisons"
              onClick={() => jump("comparisons")}
            />
          </NavGroup>
          <NavGroup label="Monitor">
            <NavItem
              icon={<Flag size={16} aria-hidden />}
              label="Attention"
              badge={attention}
              controls={panelId}
              pressed={activeTab === "attention"}
              onClick={() => togglePanel("attention")}
            />
            <NavItem
              icon={<BellRing size={16} aria-hidden />}
              label="Alerts"
              badge={alertCount}
              onClick={() => send({ type: "open", surface: "alerts" })}
            />
            <NavItem
              icon={<ChatRoundLine size={16} aria-hidden />}
              label="Copilot"
              controls={panelId}
              pressed={activeTab === "copilot"}
              onClick={() => togglePanel("copilot")}
            />
          </NavGroup>
          <div className="mt-auto flex items-center gap-2 border-t px-1 pt-3 md:justify-center md:px-0 desk:justify-start desk:px-1">
            <span
              aria-hidden="true"
              className="grid size-7 flex-none place-items-center rounded-full bg-graphite text-white"
            >
              <Grid size={14} />
            </span>
            <span className={cn(NAV_LABEL, "min-w-0 leading-tight")}>
              <span className="block truncate font-medium">
                Market Operations
              </span>
              <span className="block truncate text-xs text-muted">
                Sales workspace
              </span>
            </span>
          </div>
        </ScrollArea>
      </aside>
    </>
  );
}

function DeskHeader({
  controls,
  catalog,
  view,
  update,
  docked,
  onOpenPanel,
}: {
  controls: DeskControls;
  catalog: Catalog;
  view: View;
  update: UpdateView;
  docked: boolean;
  onOpenPanel(): void;
}) {
  const { phone, surface, send, panelId, attention } = controls;
  return (
    <header className="flex h-14 min-w-0 flex-none items-center gap-1 border-b px-2 md:gap-3 md:pr-3 md:pl-6">
      <button
        type="button"
        aria-label="Open navigation"
        onClick={() => send({ type: "open", surface: "drawer" })}
        className={cn(iconButton, "md:hidden")}
      >
        <Menu aria-hidden />
      </button>
      <Crumbs
        view={view}
        catalog={catalog}
        onPlace={(place) => update({ place, product: null, evidence: false })}
      />
      <div className="ml-auto flex flex-none items-center gap-1 md:gap-2">
        <Toggle
          label="Dashboard mode"
          values={MODES}
          value={view.mode}
          onChange={(mode) => update({ mode })}
          labelOf={modeLabel}
          iconOnly={phone}
          icon={(mode) =>
            mode === "executive" ? (
              <Grid size={16} aria-hidden />
            ) : (
              <DataTable size={16} aria-hidden />
            )
          }
        />
        <CopyLink />
        <button
          type="button"
          aria-controls={panelId}
          aria-expanded="false"
          data-tip="Open panel"
          aria-label={`Open panel, Copilot ${attention} markets need attention`}
          onClick={onOpenPanel}
          className={cn(
            button,
            "max-md:px-2",
            surface === "panel" && "hidden",
            docked ? "rail:hidden" : "rail:inline-flex",
          )}
        >
          <ChatRoundLine size={16} aria-hidden />
          <span className="max-md:hidden">Copilot</span>{" "}
          <span className={badgeClass} aria-hidden>
            {attention}
          </span>
        </button>
      </div>
    </header>
  );
}

function SearchButton({ onOpen }: { onOpen: () => void }) {
  const modifier = useModifierKey();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-keyshortcuts="Meta+K Control+K"
      data-tip="Search"
      data-tip-key={`${modifier} K`}
      className={cn(
        "mb-2 flex h-8 flex-none items-center gap-2 rounded-control bg-surface pr-1 pl-3 text-muted inset-ring inset-ring-line transition-shadow hover:inset-ring-line-strong",
        "md:justify-center md:px-0 desk:justify-start desk:pr-1 desk:pl-3",
      )}
    >
      <Search size={16} aria-hidden />
      <span className={NAV_LABEL}>Search</span>
      <span
        aria-hidden="true"
        className="ml-auto flex gap-0.5 md:hidden desk:flex"
      >
        <Kbd className="rounded-sm">{modifier}</Kbd>
        <Kbd className="rounded-sm">K</Kbd>
      </span>
    </button>
  );
}

function NavGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav
      aria-label={label}
      className="grid gap-0.5 md:mt-2 md:border-t md:pt-2 desk:mt-0 desk:border-t-0 desk:pt-0"
    >
      <p className="px-3 pt-3 pb-1 text-xs font-medium whitespace-nowrap text-muted md:hidden desk:block">
        {label}
      </p>
      {children}
    </nav>
  );
}

function NavItem({
  icon,
  label,
  badge = 0,
  pressed,
  controls,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  badge?: number;
  pressed?: boolean;
  controls?: string;
  onClick: () => void;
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
        pressed ? "text-ink [&_svg]:text-ink" : "text-ink-2 [&_svg]:text-muted",
      )}
    >
      {icon}
      <span className={NAV_LABEL}>{label}</span>
      {badge > 0 && (
        <span
          className={cn(
            badgeClass,
            "ml-auto md:absolute md:top-0.5 md:right-0.5 md:h-4 md:min-w-4 md:px-0.5 desk:static desk:h-4.5 desk:min-w-5 desk:px-1",
          )}
        >
          {badge}
        </span>
      )}
    </button>
  );
}

function Crumbs({
  view,
  catalog,
  onPlace,
}: {
  view: View;
  catalog: Catalog;
  onPlace: (place: Place) => void;
}) {
  const crumbs = crumbsOf(view, catalog);
  return (
    <nav aria-label="Drill path" className="@container/path min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1 whitespace-nowrap text-muted">
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li
              key={`${crumb.type}-${crumb.label}`}
              className={cn(
                "flex items-center gap-1",
                last ? "min-w-0" : "flex-none",
                !last &&
                  (i === crumbs.length - 2
                    ? "@max-[15rem]/path:hidden"
                    : "@max-[26rem]/path:hidden"),
              )}
            >
              {crumb.type === "link" ? (
                <button
                  type="button"
                  onClick={() => onPlace(crumb.place)}
                  className="h-7 rounded-chip px-2 text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                >
                  {crumb.label}
                </button>
              ) : (
                <span
                  aria-current="page"
                  className="truncate px-1 font-medium text-ink md:px-2"
                >
                  {crumb.label}
                </span>
              )}
              {!last && (
                <ChevronRight
                  size={14}
                  aria-hidden
                  className="flex-none text-line-strong"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function CopyLink() {
  const { view } = useView();
  const { status, copy, reset } = useCopy();
  useEffect(() => {
    if (status !== "failed") return;
    const timer = window.setTimeout(reset, 4000);
    return () => window.clearTimeout(timer);
  }, [status, reset]);
  const message = {
    idle: "",
    copying: "Copying link…",
    copied: "Link copied",
    failed: "Could not copy link",
  }[status];
  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Copy link to this view"
        data-tip={
          status === "failed" ? undefined : message || "Copy link to this view"
        }
        onClick={() => copy(linkToView(window.location.href, view))}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") reset();
        }}
        onBlur={reset}
        className={iconButton}
      >
        {status === "copied" ? <Check aria-hidden /> : <Link aria-hidden />}
      </button>
      <span
        role="status"
        className={
          status === "failed"
            ? "pointer-events-none absolute top-full right-0 z-20 mt-2 rounded-control bg-action px-2 py-1 text-xs font-medium whitespace-nowrap text-white shadow-floating"
            : "sr-only"
        }
      >
        {message}
      </span>
    </div>
  );
}

function PageHead({
  view,
  catalog,
  evidenceOrigin,
  onBack,
  onChange,
  onSetAlert,
}: {
  view: View;
  catalog: Catalog;
  evidenceOrigin: View | null;
  onBack: () => void;
  onChange: (changes: Partial<View>) => void;
  onSetAlert: () => void;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-x-5 gap-y-3 @min-[720px]/main:items-end">
      <div className="min-w-0">
        <h1
          tabIndex={-1}
          className="w-fit max-w-full rounded-chip font-display text-2xl leading-tight font-medium tracking-tight @min-[480px]/main:text-3xl"
        >
          {titleOf(view, catalog)}
        </h1>
        <p className="mt-1 text-muted">{scopeLineOf(view, catalog)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {view.evidence && (
          <button
            type="button"
            onClick={onBack}
            className={cn(button, "[&_svg]:text-ink")}
          >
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
            {REGION_IDS.map((id) => (
              <NativeSelectOption key={id} value={id}>
                {catalog.regions[id].name}
              </NativeSelectOption>
            ))}
          </NativeSelectOptGroup>
          <NativeSelectOptGroup label="Markets">
            {MARKET_IDS.map((id) => (
              <NativeSelectOption key={id} value={id}>
                {catalog.markets[id].name}
              </NativeSelectOption>
            ))}
          </NativeSelectOptGroup>
        </NativeSelect>
        <NativeSelect
          aria-label="Product"
          icon={<Layers />}
          value={view.product ?? ""}
          onChange={(event) =>
            onChange({ product: productOfValue(event.target.value) })
          }
        >
          <NativeSelectOption value="">All products</NativeSelectOption>
          {PRODUCT_IDS.map((id) => (
            <NativeSelectOption key={id} value={id}>
              {catalog.products[id].name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Reporting month"
          icon={<CalendarDays />}
          value={view.period}
          onChange={(event) => {
            const period = event.target.value;
            if (isPeriod(period)) onChange({ period });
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
            onClick={onSetAlert}
            className="inline-flex h-8 flex-none items-center gap-2 rounded-control bg-action px-3 font-medium whitespace-nowrap text-white transition-colors hover:bg-graphite [&_svg]:text-lime"
          >
            <BellRing size={16} aria-hidden />
            Set alert
          </button>
        )}
      </div>
    </div>
  );
}
