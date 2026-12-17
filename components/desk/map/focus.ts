/*
The map and its ranked list expose a market control for each visible country.
After a board replacement, prefer the selected market. Otherwise use the map's tab stop or the first list row.
*/

export { isMarketControl, mapTabStop, mapFocusTarget }

type MarketControl = SVGPathElement | HTMLButtonElement

const MARKET = "[data-geo-market]"

const isMarketControl = (element: Element): boolean => element.matches(MARKET)

const mapTabStop = (root: ParentNode): MarketControl | null => root.querySelector<MarketControl>(`${MARKET}[tabindex="0"],button${MARKET}`)

const mapFocusTarget = (root: ParentNode): MarketControl | null => root.querySelector<MarketControl>(`${MARKET}[aria-pressed="true"]`) ?? mapTabStop(root)
