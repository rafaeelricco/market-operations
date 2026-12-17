export { mayPortfolio, germanyMarch }

import { PORTFOLIO, type View } from "@domain/view"

const mayPortfolio: View = {
  place: PORTFOLIO,
  product: null,
  period: "2026-05",
  months: 12,
  from: null,
  mode: "executive",
  metric: "attainment",
  compare: null,
  compare2: null,
  attention: "all",
  search: "",
  show: null,
  sort: null,
  evidence: false,
}

const germanyMarch: View = {
  ...mayPortfolio,
  place: { type: "market", id: "de" },
  period: "2026-03",
}
