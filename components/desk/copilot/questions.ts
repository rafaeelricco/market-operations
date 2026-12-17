/*
Only Germany's March dip has a dedicated market answer in the demo.
Other markets open their sales record directly and offer broader questions by name.
On Germany in March 2026 the dip starter says “here” and “this month”, which the route resolves from the view.
*/

export { GERMANY_DIP_QUESTION, HERE_DIP_QUESTION, explainQuestion, suggestions }

import type { Market } from "@domain/catalog"
import type { Scope } from "@domain/view"

const GERMANY_DIP_QUESTION = "Why did Germany’s revenue dip in March 2026?"
const HERE_DIP_QUESTION = "Why did revenue dip here this month?"

const BROAD = ["Give me a portfolio summary", "Which markets are at risk?", "Compare APAC and Europe", "What’s behind the forecast miss?", "Will sales grow next year?"] as const

const explainQuestion = (market: Market): string | null => (market.id === "de" && market.anomaly?.period === "2026-03" ? GERMANY_DIP_QUESTION : null)

function dipQuestions({ place, period }: Pick<Scope, "place" | "period">): string[] {
  if (place.type === "portfolio") return [GERMANY_DIP_QUESTION]
  if (place.type !== "market" || place.id !== "de") return []
  return [period === "2026-03" ? HERE_DIP_QUESTION : GERMANY_DIP_QUESTION]
}

function suggestions(asked: readonly string[], scope: Pick<Scope, "place" | "period">): string[] {
  return [...dipQuestions(scope), ...BROAD].filter((question) => !asked.includes(question))
}
