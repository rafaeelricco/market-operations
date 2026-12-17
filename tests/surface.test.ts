import { describe, expect, test } from "vitest"
import { catalog } from "@server/catalog"
import { NO_SURFACE, announcementOf, crumbsOf, isCommandShortcut, isPanelShown, surfaceStep, titleOf } from "@desk/surface"
import { PORTFOLIO, type View } from "@domain/view"
import { mayPortfolio } from "@/tests/views"

const germany: View = {
  ...mayPortfolio,
  place: { type: "market", id: "de" },
}
const veltrix: View = { ...germany, product: "veltrix" }

describe("isCommandShortcut", () => {
  const key = { key: "k", code: "KeyK", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }

  test("Ctrl and Meta use the typed letter when the keyboard layout moves K", () => {
    expect(isCommandShortcut({ ...key, code: "KeyM" })).toBe(true)
    expect(isCommandShortcut({ ...key, key: "K", ctrlKey: false, metaKey: true })).toBe(true)
    expect(isCommandShortcut({ ...key, key: "m" })).toBe(false)
    expect(isCommandShortcut({ ...key, ctrlKey: false })).toBe(false)
    expect(isCommandShortcut({ ...key, shiftKey: true })).toBe(false)
  })

  test("a non-Latin layout or Alt uses the physical K key", () => {
    expect(isCommandShortcut({ ...key, key: "л" })).toBe(true)
    expect(isCommandShortcut({ ...key, key: "л", code: "KeyM" })).toBe(false)
    expect(isCommandShortcut({ ...key, key: "m", altKey: true })).toBe(true)
    expect(isCommandShortcut({ ...key, key: "k", code: "KeyM", altKey: true })).toBe(false)
  })
})

describe("surfaceStep", () => {
  test("only the current surface can close itself", () => {
    expect(surfaceStep("alerts", { type: "closed", surface: "command" })).toBe("alerts")
    expect(surfaceStep("panel", { type: "closed", surface: "panel" })).toBe(NO_SURFACE)
  })

  test("the shortcut toggles commands and protects the alert form", () => {
    const shortcut = { type: "shortcut" } as const
    expect(surfaceStep(NO_SURFACE, shortcut)).toBe("command")
    expect(surfaceStep("command", shortcut)).toBe(NO_SURFACE)
    expect(surfaceStep("drawer", shortcut)).toBe("command")
    expect(surfaceStep("alerts", shortcut)).toBe("alerts")
  })
})

test("floating and docked panels use different visibility controls", () => {
  expect(isPanelShown("panel", false, true)).toBe(true)
  expect(isPanelShown("command", true, true)).toBe(false)
  expect(isPanelShown(NO_SURFACE, true, false)).toBe(true)
  expect(isPanelShown("panel", false, false)).toBe(false)
})

describe("crumbs and titles", () => {
  test("a product breadcrumb shows the full path through its region and market", () => {
    expect(crumbsOf(germany, catalog)).toEqual([
      { type: "link", label: "Portfolio", place: PORTFOLIO },
      { type: "link", label: "Europe", place: { type: "region", id: "eu" } },
      { type: "current", label: "Germany" },
    ])
    const crumbs = crumbsOf(veltrix, catalog)
    expect(crumbs.map((crumb) => crumb.type)).toEqual(["link", "link", "link", "current"])
    expect(crumbs.at(-1)?.label).toBe("Veltrix")
  })

  test("the title is the place, or the full scope in evidence", () => {
    const apac: View = {
      ...mayPortfolio,
      place: { type: "region", id: "apac" },
    }
    expect(titleOf(apac, catalog)).toBe("APAC")
    expect(titleOf(veltrix, catalog)).toBe("Germany")
    expect(titleOf({ ...veltrix, evidence: true }, catalog)).toBe("Germany · Veltrix")
  })

  test("the announcement names the mode and scope", () => {
    expect(announcementOf(germany, catalog)).toBe("Executive view of Germany, May 2026")
    expect(announcementOf({ ...germany, evidence: true }, catalog)).toBe("Showing source data for Germany, May 2026")
  })
})
