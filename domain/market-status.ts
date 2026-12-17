/*
The latest all-product snapshot uses the catalog status, its label and severity order.
Other selections compare the market's attainment with its forecast.
*/

export { type MarketStatus, STATUS_LABEL, STATUS_SEVERITY, hasSnapshot, meetsPlan, planStatusOf, marketStatusOf, isFlagged }

import { LATEST_PERIOD, type Status } from "@domain/ids"
import type { Scope } from "@domain/view"

type ReportingScope = Pick<Scope, "product" | "period">

type MarketStatus = { type: "snapshot"; status: Status } | { type: "plan"; met: boolean }

const STATUS_LABEL: Record<Status, string> = {
  on_track: "On track",
  at_risk: "At risk",
  off_track: "Off track",
}

const STATUS_SEVERITY: Record<Status, number> = {
  off_track: 0,
  at_risk: 1,
  on_track: 2,
}

const hasSnapshot = (scope: ReportingScope): boolean => scope.product === null && scope.period === LATEST_PERIOD

const meetsPlan = (attainment: number): boolean => attainment >= 100

const planStatusOf = (attainment: number): Extract<MarketStatus, { type: "plan" }> => ({ type: "plan", met: meetsPlan(attainment) })

const marketStatusOf = (scope: ReportingScope, status: Status, attainment: number): MarketStatus => (hasSnapshot(scope) ? { type: "snapshot", status } : planStatusOf(attainment))

const isFlagged = (status: MarketStatus): boolean => {
  switch (status.type) {
    case "snapshot":
      return status.status !== "on_track"
    case "plan":
      return !status.met
    default:
      return status satisfies never
  }
}
