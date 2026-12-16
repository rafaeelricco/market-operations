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
} from "@desk/surface";
import { commandItems, wrapIndex } from "@desk/command-items";
import { PORTFOLIO, type View } from "@domain/view";
import { mayPortfolio } from "@/tests/views";

const germany: View = {
  ...mayPortfolio,
  place: { type: "market", id: "de" },
};
const veltrix: View = { ...germany, product: "veltrix" };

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

describe("surfaceStep", () => {
  test.each(["drawer", "command", "alerts", "panel"] as const)(
    "opens %s when nothing is open",
    (surface) => {
      expect(surfaceStep(NO_SURFACE, { type: "open", surface })).toBe(surface);
    },
  );

  test("opening a surface replaces the current one", () => {
    expect(surfaceStep("drawer", { type: "open", surface: "command" })).toBe(
      "command",
    );
    expect(surfaceStep("panel", { type: "open", surface: "alerts" })).toBe(
      "alerts",
    );
  });

  test.each(["drawer", "command", "alerts", "panel", NO_SURFACE] as const)(
    "Escape leaves no surface open from %s",
    (surface) => {
      expect(surfaceStep(surface, { type: "escape" })).toBe(NO_SURFACE);
    },
  );

  test("only the current surface can close itself", () => {
    expect(surfaceStep("alerts", { type: "closed", surface: "command" })).toBe(
      "alerts",
    );
    expect(surfaceStep("panel", { type: "closed", surface: "panel" })).toBe(
      NO_SURFACE,
    );
  });

  test("the shortcut toggles commands and protects the alert form", () => {
    const shortcut = { type: "shortcut" } as const;
    expect(surfaceStep(NO_SURFACE, shortcut)).toBe("command");
    expect(surfaceStep("command", shortcut)).toBe(NO_SURFACE);
    expect(surfaceStep("drawer", shortcut)).toBe("command");
    expect(surfaceStep("alerts", shortcut)).toBe("alerts");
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
    expect(crumbsOf(mayPortfolio, catalog)).toEqual([
      { type: "current", label: "Portfolio" },
    ]);
  });

  test("a market drills through its region; a product is the current page", () => {
    expect(crumbsOf(germany, catalog)).toEqual([
      { type: "link", label: "Portfolio", place: PORTFOLIO },
      { type: "link", label: "Europe", place: { type: "region", id: "eu" } },
      { type: "current", label: "Germany" },
    ]);
    const crumbs = crumbsOf(veltrix, catalog);
    expect(crumbs.map((crumb) => crumb.type)).toEqual([
      "link",
      "link",
      "link",
      "current",
    ]);
    expect(crumbs.at(-1)?.label).toBe("Veltrix");
  });

  test("the title is the place, or the full scope in evidence", () => {
    const apac: View = {
      ...mayPortfolio,
      place: { type: "region", id: "apac" },
    };
    expect(titleOf(apac, catalog)).toBe("APAC");
    expect(titleOf(veltrix, catalog)).toBe("Germany");
    expect(titleOf({ ...veltrix, evidence: true }, catalog)).toBe(
      "Germany · Veltrix",
    );
  });

  test("the scope line counts members or names the market", () => {
    expect(scopeLineOf(mayPortfolio, catalog)).toBe(
      "May 2026 · 13 markets · 5 products · USD",
    );
    expect(scopeLineOf(veltrix, catalog)).toBe(
      "May 2026 · DE · Europe · Veltrix · USD",
    );
    const record: View = { ...mayPortfolio, evidence: true, period: "2026-03" };
    expect(scopeLineOf(record, catalog)).toBe("Sales record · Mar 2026 · USD");
  });

  test("the announcement names the mode and scope", () => {
    expect(announcementOf(germany, catalog)).toBe(
      "Executive view of Germany, May 2026",
    );
    expect(announcementOf({ ...germany, evidence: true }, catalog)).toBe(
      "Showing source data for Germany, May 2026",
    );
  });
});

test("select values round-trip places and products", () => {
  for (const place of [
    PORTFOLIO,
    germany.place,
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
    expect(items.slice(0, 2)).toMatchObject([
      { key: "market-de", group: "Below forecast" },
      { key: "market-jp", group: "Below forecast" },
    ]);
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
    expect(marketKeys("off track")).toEqual(["market-de", "market-es"]);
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
