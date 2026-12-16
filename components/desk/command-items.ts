/*
The command menu lists matching markets below forecast first, then other markets and actions.
*/

export { type CommandItem, commandItems, wrapIndex };

import type { Catalog, MarketSnapshot } from "@domain/catalog";
import { MARKET_IDS, type MarketId, type Status } from "@domain/ids";

type CommandItem = {
  label: string;
  detail: string;
} & (
  | {
      type: "market";
      key: `market-${MarketId}`;
      group: "Below forecast" | "Markets";
      id: MarketId;
    }
  | { type: "ask"; key: "ask"; group: "Actions"; question: string }
  | { type: "alerts"; key: "alerts"; group: "Actions" }
);

const STATUS_WORDS: Record<Status, string> = {
  on_track: "On track",
  at_risk: "At risk",
  off_track: "Off track",
};

const wordsOf = (query: string): string[] =>
  query.toLowerCase().split(/\s+/).filter(Boolean);
const matchesAll = (words: readonly string[], haystack: string): boolean =>
  words.every((word) => haystack.toLowerCase().includes(word));

const commandItems = (
  query: string,
  catalog: Catalog,
  snapshots: readonly MarketSnapshot[],
): CommandItem[] => {
  const words = wordsOf(query);
  const below = new Set(
    snapshots.filter((s) => s.attainment < 100).map((s) => s.id),
  );
  const markets = MARKET_IDS.map((id) =>
    marketItem(id, below.has(id), catalog),
  ).filter((item) =>
    matchesAll(
      words,
      `${item.label} ${item.detail} ${catalog.markets[item.id].iso2}`,
    ),
  );
  const ordered = [
    ...markets.filter((m) => m.group === "Below forecast"),
    ...markets.filter((m) => m.group === "Markets"),
  ];
  return [...ordered, ...actionItems(query.trim(), words)];
};

const marketItem = (
  id: MarketId,
  belowForecast: boolean,
  catalog: Catalog,
): Extract<CommandItem, { type: "market" }> => {
  const market = catalog.markets[id];
  return {
    type: "market",
    key: `market-${id}`,
    group: belowForecast ? "Below forecast" : "Markets",
    id,
    label: market.name,
    detail: `${catalog.regions[market.regionId].name} · ${STATUS_WORDS[market.status]}`,
  };
};

const actionItems = (
  question: string,
  words: readonly string[],
): CommandItem[] => {
  const ask: CommandItem = {
    type: "ask",
    key: "ask",
    group: "Actions",
    question,
    label: question ? `Ask “${question}”` : "Ask the copilot",
    detail: "Answers cite the sales records",
  };
  const alerts: CommandItem = {
    type: "alerts",
    key: "alerts",
    group: "Actions",
    label: "Set a market alert",
    detail: "Threshold on attainment or growth",
  };
  return matchesAll(words, "set a market alert notify threshold bell")
    ? [ask, alerts]
    : [ask];
};

const wrapIndex = (index: number, step: number, length: number): number =>
  length === 0 ? 0 : (((index + step) % length) + length) % length;
