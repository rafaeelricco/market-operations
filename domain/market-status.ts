/*
The latest all-product snapshot carries the catalog status.
Other selections compare the market's attainment with its forecast.
*/

export { type MarketStatus, hasSnapshot, marketStatusOf, isFlagged };

import { LATEST_PERIOD, type Status } from "@domain/ids";
import type { Scope } from "@domain/view";

type ReportingScope = Pick<Scope, "product" | "period">;

type MarketStatus =
  { type: "snapshot"; status: Status } | { type: "plan"; met: boolean };

const hasSnapshot = (scope: ReportingScope): boolean =>
  scope.product === null && scope.period === LATEST_PERIOD;

const marketStatusOf = (
  scope: ReportingScope,
  status: Status,
  attainment: number,
): MarketStatus =>
  hasSnapshot(scope)
    ? { type: "snapshot", status }
    : { type: "plan", met: attainment >= 100 };

const isFlagged = (status: MarketStatus): boolean => {
  switch (status.type) {
    case "snapshot":
      return status.status !== "on_track";
    case "plan":
      return !status.met;
    default:
      return status satisfies never;
  }
};
