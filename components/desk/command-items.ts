/*
The command menu lists matching markets below forecast first, then other markets and actions.
Every query offers the copilot action, even when no markets match.
*/

export { type CommandItem, commandItems }

import { marketsOf, type Catalog, type MarketSnapshot } from "@domain/catalog"
import type { MarketId } from "@domain/ids"
import { STATUS_LABEL, meetsPlan } from "@domain/market-status"

type CommandItem = {
  label: string
  detail: string
} & (
  | {
      type: "market"
      key: `market-${MarketId}`
      group: "Below forecast" | "Markets"
      id: MarketId
    }
  | { type: "ask"; key: "ask"; group: "Actions"; question: string }
  | { type: "alerts"; key: "alerts"; group: "Actions" }
)

type CommandItems = [CommandItem, ...CommandItem[]]

const wordsOf = (query: string): string[] => query.toLowerCase().split(/\s+/).filter(Boolean)
const matchesAll = (words: readonly string[], haystack: string): boolean => words.every((word) => haystack.toLowerCase().includes(word))

const commandItems = (query: string, catalog: Catalog, snapshots: readonly MarketSnapshot[]): Readonly<CommandItems> => {
  const words = wordsOf(query)
  const below = new Set(snapshots.filter((s) => !meetsPlan(s.attainment)).map((s) => s.id))
  const markets: Extract<CommandItem, { type: "market" }>[] = []
  for (const { id, name, regionId, status, iso2 } of marketsOf(catalog)) {
    const detail = `${catalog.regions[regionId].name} · ${STATUS_LABEL[status]}`
    if (!matchesAll(words, `${name} ${detail} ${iso2}`)) continue
    markets.push({ type: "market", key: `market-${id}`, group: below.has(id) ? "Below forecast" : "Markets", id, label: name, detail })
  }
  const items = actionItems(query.trim(), words)
  items.unshift(...markets.filter((m) => m.group === "Below forecast"), ...markets.filter((m) => m.group === "Markets"))
  return items
}

const actionItems = (question: string, words: readonly string[]): CommandItems => {
  const ask: CommandItem = {
    type: "ask",
    key: "ask",
    group: "Actions",
    question,
    label: question ? `Ask “${question}”` : "Ask the copilot",
    detail: "Answers cite the sales records",
  }
  const alerts: CommandItem = {
    type: "alerts",
    key: "alerts",
    group: "Actions",
    label: "Set a market alert",
    detail: "Threshold on attainment or growth",
  }
  return matchesAll(words, "set a market alert notify threshold bell") ? [ask, alerts] : [ask]
}
