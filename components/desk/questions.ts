/*
Only Germany's March dip has a dedicated market answer in the demo.
Other markets open their sales record directly and offer broader questions by name.
*/

export { GERMANY_DIP_QUESTION, STARTERS, explainQuestion, suggestions };

import type { Market } from "@domain/catalog";
import type { Place } from "@domain/view";

const GERMANY_DIP_QUESTION = "Why did Germany’s revenue dip in March 2026?";

const STARTERS = [
  GERMANY_DIP_QUESTION,
  "Give me a portfolio summary",
  "Which markets are at risk?",
  "Compare APAC and Europe",
  "What’s behind the forecast miss?",
  "Will sales grow next year?",
] as const;

const explainQuestion = (market: Market): string | null =>
  market.id === "de" && market.anomaly?.period === "2026-03"
    ? GERMANY_DIP_QUESTION
    : null;

function suggestions(asked: readonly string[], place: Place): string[] {
  const includeGermany =
    place.type === "portfolio" ||
    (place.type === "market" && place.id === "de");
  return STARTERS.filter(
    (question) =>
      !asked.includes(question) &&
      (includeGermany || question !== GERMANY_DIP_QUESTION),
  );
}
