/*
The Desk shell's overlay transitions and navigation labels.

One overlay can be open at a time. The docked panel is independent.
A late close event leaves a replacement overlay intact. The command shortcut preserves an open alert form.
The shortcut falls back to the physical K key when the layout or modifier changes the character.
*/

export {
  type Surface,
  type SurfaceEvent,
  type Section,
  type InspectRecord,
  NO_SURFACE,
  isCommandShortcut,
  surfaceStep,
  isPanelShown,
  crumbsOf,
  titleOf,
  scopeLineOf,
  announcementOf,
  placeValueOf,
  placeOfValue,
  productOfValue,
  sectionId,
}

import { placeNameOf, productNameOf, scopeNameOf, type Catalog } from "@domain/catalog"
import { CURRENCY, count, formatPeriod } from "@domain/format"
import { MARKET_IDS, PRODUCT_IDS, isMarketId, isProductId, isRegionId, type ProductId } from "@domain/ids"
import { PORTFOLIO, type Place, type Scope, type View } from "@domain/view"

type Surface = "none" | "drawer" | "command" | "alerts" | "panel"
type SurfaceKind = Exclude<Surface, "none">

type SurfaceEvent = { type: "open"; surface: SurfaceKind } | { type: "closed"; surface: SurfaceKind } | { type: "escape" } | { type: "shortcut" }

const NO_SURFACE: Surface = "none"

type ShortcutKey = Pick<KeyboardEvent, "metaKey" | "ctrlKey" | "shiftKey" | "altKey" | "key" | "code">

const isCommandShortcut = (event: ShortcutKey): boolean => {
  if (event.shiftKey || !(event.metaKey || event.ctrlKey)) return false
  const typed = /^[a-z0-9]$/i.test(event.key) && !event.altKey ? event.key.toLowerCase() : ""
  return typed ? typed === "k" : event.code === "KeyK"
}

const surfaceStep = (state: Surface, event: SurfaceEvent): Surface => {
  switch (event.type) {
    case "open":
      return event.surface
    case "closed":
      return state === event.surface ? NO_SURFACE : state
    case "escape":
      return NO_SURFACE
    case "shortcut":
      if (state === "alerts") return state
      return state === "command" ? NO_SURFACE : "command"
    default:
      return event satisfies never
  }
}

const isPanelShown = (surface: Surface, docked: boolean, floating: boolean): boolean => (floating ? surface === "panel" : docked)

type Crumb = { type: "link"; label: string; place: Place } | { type: "current"; label: string }

const crumbsOf = (view: Pick<View, "place" | "product">, catalog: Catalog): Crumb[] => {
  const places = placePath(view.place, catalog)
  const product = productNameOf(view.product, catalog)
  const crumbs = places.map((place, index): Crumb => {
    const label = placeNameOf(place, catalog)
    return product === null && index === places.length - 1 ? { type: "current", label } : { type: "link", label, place }
  })
  return product === null ? crumbs : [...crumbs, { type: "current", label: product }]
}

const placePath = (place: Place, catalog: Catalog): Place[] => {
  switch (place.type) {
    case "portfolio":
      return [PORTFOLIO]
    case "region":
      return [PORTFOLIO, place]
    case "market":
      return [PORTFOLIO, { type: "region", id: catalog.markets[place.id].regionId }, place]
    default:
      return place satisfies never
  }
}

const titleOf = (view: View, catalog: Catalog): string => (view.evidence ? scopeNameOf(view, catalog) : placeNameOf(view.place, catalog))

const marketCount = (place: Exclude<Place, { type: "market" }>, catalog: Catalog): number =>
  place.type === "portfolio" ? MARKET_IDS.length : MARKET_IDS.filter((id) => catalog.markets[id].regionId === place.id).length

const scopeLineOf = (view: View, catalog: Catalog): string => {
  const month = formatPeriod(view.period)
  if (view.evidence) return `Sales record · ${month} · ${CURRENCY}`
  const where =
    view.place.type === "market" ? `${catalog.markets[view.place.id].iso2} · ${catalog.regions[catalog.markets[view.place.id].regionId].name}` : `${count(marketCount(view.place, catalog))} markets`
  const what = productNameOf(view.product, catalog) ?? `${count(PRODUCT_IDS.length)} products`
  return `${month} · ${where} · ${what} · ${CURRENCY}`
}

const announcementOf = (view: View, catalog: Catalog): string =>
  `${view.evidence ? "Showing source data for" : `${view.mode === "executive" ? "Executive" : "Analyst"} view of`} ${scopeNameOf(view, catalog)}, ${formatPeriod(view.period)}`

const placeValueOf = (place: Place): string => (place.type === "portfolio" ? "" : place.id)

const placeOfValue = (value: string): Place =>
  isMarketId(value) ? { type: "market", id: value }
  : isRegionId(value) ? { type: "region", id: value }
  : PORTFOLIO

const productOfValue = (value: string): ProductId | null => (isProductId(value) ? value : null)

type Section = "overview" | "markets" | "products" | "comparisons"
type InspectRecord = (scope: Scope, source: HTMLButtonElement) => void

const sectionId = (section: Exclude<Section, "overview"> | "record"): string => `section-${section}`
