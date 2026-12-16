import { describe, expect, test } from "vitest";
import { catalog } from "@server/catalog";
import { MARKET_IDS, type MarketId } from "@domain/ids";
import type { MarketSnapshot } from "@domain/catalog";
import {
  NO_SURFACE,
  announcementOf,
  crumbsOf,
  isPanelShown,
  placeOfValue,
  placeValueOf,
  productOfValue,
  scopeLineOf,
  surfaceStep,
  titleOf,
  type Surface,
  type SurfaceEvent,
} from "@desk/surface";
import { commandItems, wrapIndex } from "@desk/command-items";
import { PORTFOLIO, type View } from "@domain/view";

const view = (changes: Partial<View> = {}): View => ({
  place: PORTFOLIO,
  product: null,
  period: "2026-05",
  months: 12,
  from: null,
  mode: "executive",
  metric: "attainment",
  compare: null,
  compare2: null,
  search: "",
  show: null,
  sort: null,
  evidence: false,
  ...changes,
});
const germany = { type: "market", id: "de" } as const;

const snapshot = (id: MarketId, attainment: number): MarketSnapshot => ({
  id,
  name: catalog.markets[id].name,
  regionId: catalog.markets[id].regionId,
  attainment,
  growth: 0,
  gap: 0,
});
const snapshots = MARKET_IDS.map((id) =>
  snapshot(id, id === "de" || id === "jp" ? 92 : 104),
);

const run = (events: SurfaceEvent[], from: Surface = NO_SURFACE): Surface =>
  events.reduce(surfaceStep, from);

describe("surfaceStep", () => {
  test("opening one surface replaces another", () => {
    expect(
      run([
        { type: "open", surface: "drawer" },
        { type: "open", surface: "command" },
      ]),
    ).toEqual("command");
    expect(
      run([
        { type: "open", surface: "panel" },
        { type: "open", surface: "alerts" },
      ]),
    ).toEqual("alerts");
  });

  test("Escape closes whatever is on top", () => {
    for (const surface of ["drawer", "command", "alerts", "panel"] as const)
      expect(run([{ type: "open", surface }, { type: "escape" }])).toEqual(
        NO_SURFACE,
      );
    expect(run([{ type: "escape" }])).toEqual(NO_SURFACE);
  });

  test("a late close from a replaced surface is ignored", () => {
    expect(
      run([
        { type: "open", surface: "command" },
        { type: "open", surface: "alerts" },
        { type: "closed", surface: "command" },
      ]),
    ).toEqual("alerts");
    expect(
      run([
        { type: "open", surface: "panel" },
        { type: "closed", surface: "panel" },
      ]),
    ).toEqual(NO_SURFACE);
  });

  test("the shortcut toggles the command menu but keeps an alert form open", () => {
    expect(run([{ type: "shortcut" }])).toEqual("command");
    expect(run([{ type: "shortcut" }, { type: "shortcut" }])).toEqual(
      NO_SURFACE,
    );
    expect(
      run([{ type: "open", surface: "drawer" }, { type: "shortcut" }]),
    ).toEqual("command");
    expect(
      run([{ type: "open", surface: "alerts" }, { type: "shortcut" }]),
    ).toEqual("alerts");
  });
});

test("the floating panel follows the surface; the docked panel follows its flag", () => {
  expect(isPanelShown("panel", false, true)).toBe(true);
  expect(isPanelShown("command", true, true)).toBe(false);
  expect(isPanelShown(NO_SURFACE, true, false)).toBe(true);
  expect(isPanelShown("panel", false, false)).toBe(false);
});

describe("crumbs and titles", () => {
  test("the portfolio is a single current crumb", () => {
    expect(crumbsOf(view(), catalog)).toEqual([
      { type: "current", label: "Portfolio" },
    ]);
  });

  test("a market drills through its region; a product is the current page", () => {
    expect(crumbsOf(view({ place: germany }), catalog)).toEqual([
      { type: "link", label: "Portfolio", place: PORTFOLIO },
      { type: "link", label: "Europe", place: { type: "region", id: "eu" } },
      { type: "current", label: "Germany" },
    ]);
    expect(
      crumbsOf(view({ place: germany, product: "veltrix" }), catalog).map(
        (c) => c.type,
      ),
    ).toEqual(["link", "link", "link", "current"]);
  });

  test("the title is the place, or the full scope in evidence", () => {
    expect(titleOf(view({ place: germany, product: "veltrix" }), catalog)).toBe(
      "Germany",
    );
    expect(
      titleOf(
        view({ place: germany, product: "veltrix", evidence: true }),
        catalog,
      ),
    ).toBe("Germany · Veltrix");
    expect(
      titleOf(view({ place: { type: "region", id: "apac" } }), catalog),
    ).toBe("APAC");
  });

  test("the scope line counts members or names the market", () => {
    expect(scopeLineOf(view(), catalog)).toBe(
      "May 2026 · 13 markets · 5 products · USD",
    );
    expect(
      scopeLineOf(view({ place: germany, product: "veltrix" }), catalog),
    ).toBe("May 2026 · DE · Europe · Veltrix · USD");
    expect(
      scopeLineOf(view({ evidence: true, period: "2026-03" }), catalog),
    ).toBe("Sales record · Mar 2026 · USD");
  });

  test("the announcement names the mode and scope", () => {
    expect(announcementOf(view({ place: germany }), catalog)).toBe(
      "Executive view of Germany, May 2026",
    );
    expect(
      announcementOf(view({ place: germany, evidence: true }), catalog),
    ).toBe("Showing source data for Germany, May 2026");
  });
});

test("select values round-trip places and products", () => {
  for (const place of [
    PORTFOLIO,
    germany,
    { type: "region", id: "latam" } as const,
  ])
    expect(placeOfValue(placeValueOf(place))).toEqual(place);
  expect(placeOfValue("nowhere")).toEqual(PORTFOLIO);
  expect(productOfValue("calyx")).toBe("calyx");
  expect(productOfValue("")).toBeNull();
});

describe("commandItems", () => {
  test("markets below forecast come first, then the rest, then actions", () => {
    const items = commandItems("", catalog, snapshots);
    expect(items.slice(0, 2).map((i) => i.key)).toEqual([
      "market-de",
      "market-jp",
    ]);
    expect(items.slice(0, 2).every((i) => i.group === "Below forecast")).toBe(
      true,
    );
    expect(items.filter((i) => i.type === "market")).toHaveLength(13);
    expect(items.slice(-2).map((i) => i.type)).toEqual(["ask", "alerts"]);
  });

  test("every word must match the name, region, status or ISO code", () => {
    const marketKeys = (query: string) =>
      commandItems(query, catalog, snapshots)
        .filter((i) => i.type === "market")
        .map((i) => i.key);
    expect(marketKeys("germ")).toEqual(["market-de"]);
    expect(marketKeys("GB")).toEqual(["market-gb"]);
    expect(marketKeys("europe germany")).toEqual(["market-de"]);
    expect(marketKeys("asia germany")).toEqual([]);
    const offTrack = commandItems("off track", catalog, snapshots).flatMap(
      (i) => (i.type === "market" ? [i.id] : []),
    );
    expect(offTrack.length).toBeGreaterThan(0);
    expect(
      offTrack.every((id) => catalog.markets[id].status === "off_track"),
    ).toBe(true);
  });

  test("asking the copilot carries the query and survives any filter", () => {
    const items = commandItems("  why did revenue dip  ", catalog, snapshots);
    expect(items).toContainEqual(
      expect.objectContaining({ type: "ask", question: "why did revenue dip" }),
    );
    expect(items.some((i) => i.type === "alerts")).toBe(false);
    expect(
      commandItems("alert", catalog, snapshots).map((i) => i.type),
    ).toEqual(["ask", "alerts"]);
  });
});

test("wrapIndex wraps both ends and tolerates an empty list", () => {
  expect(wrapIndex(0, -1, 4)).toBe(3);
  expect(wrapIndex(3, 1, 4)).toBe(0);
  expect(wrapIndex(1, 1, 4)).toBe(2);
  expect(wrapIndex(0, 1, 0)).toBe(0);
});
