/*
The interactive shell around the server-rendered board.

*/

"use client";

export { Desk };

import { ScrollArea } from "@ui/scroll-area";
import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { BrandMark } from "@desk/frame";
import { useView, type UpdateView } from "@desk/use-view";
import {
  CalendarDays,
  Check,
  ChevronRight,
  DataTable,
  Globe,
  Grid,
  Home,
  Layers,
  Link,
  Menu,
  Package,
  Radar,
  Undo,
  X,
} from "@ui/icons";
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "@ui/native-select";
import { Toggle } from "@ui/toggle";
import { useCopy } from "@ui/use-copy";
import { Tooltips } from "@ui/tooltip";
import {
  placeNameOf,
  type Catalog,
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
  type Mode,
  type Place,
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

function revealSection(main: HTMLElement, section: Section) {
  const target =
    section === "overview"
      ? main.querySelector("h1")
      : main.querySelector(`#${sectionId(section)} h2`);
  if (!(target instanceof HTMLElement)) return false;
  const frame = target.closest("section") ?? target;
  const top =
    section === "overview"
      ? 0
      : main.scrollTop +
        frame.getBoundingClientRect().top -
        main.getBoundingClientRect().top -
        16;
  main.scrollTo({
    top,
    behavior: "instant",
  });
  target.focus({ preventScroll: true });
  return true;
}

function Desk({
  catalog,
  children,
}: {
  catalog: Catalog;
  children: ReactNode;
}) {
  const { view, update, pending, evidenceOrigin } = useView();

  const [surface, send] = useReducer(surfaceStep, NO_SURFACE);

  const phone = useMediaQuery(PHONE);
  const main = useRef<HTMLElement>(null);
  const pendingSection = useRef<Section | null>(null);

  const controls: DeskControls = {
    phone,
    surface,
    send,
  };
  const drawerOpen = surface === "drawer";
  const floatingPanelOpen = false;
  const { nav } = useOverlayFocus(
    phone && drawerOpen,
    floatingPanelOpen,
  );

  // Let the new board mount and the drawer release focus before moving it.
  useEffect(() => {
    if (pending || drawerOpen || !pendingSection.current || !main.current)
      return;
    if (revealSection(main.current, pendingSection.current)) {
      pendingSection.current = null;
    }
  }, [pending, drawerOpen, children]);

  function back() {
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
        jump={jump}
      />

      <div
        inert={floatingPanelOpen || (phone && drawerOpen)}
        className={cn(
          "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface",
          "md:my-2 md:mr-2 md:rounded-frame md:shadow-ring",
        )}
      >
        <DeskHeader
          controls={controls}
          catalog={catalog}
          view={view}
          update={update}
        />

        <ScrollArea
          className="flex-1"
          viewportProps={{
            render: <main ref={main} aria-busy={pending} />,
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
};

function Navigation({
  controls,
  nav,
  floatingPanelOpen,
  jump,
}: {
  controls: DeskControls;
  nav: RefObject<HTMLElement | null>;
  floatingPanelOpen: boolean;
  jump(section: Section): void;
}) {
  const { phone, surface, send } = controls;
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
}: {
  controls: DeskControls;
  catalog: Catalog;
  view: View;
  update: UpdateView;
}) {
  const { phone, send } = controls;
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
      </div>
    </header>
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
        onClick={() => copy(window.location.href)}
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
}: {
  view: View;
  catalog: Catalog;
  evidenceOrigin: View | null;
  onBack: () => void;
  onChange: (changes: Partial<View>) => void;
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
      </div>
    </div>
  );
}
