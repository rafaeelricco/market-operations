/*
The dataset's closed sets of identifiers, statuses and reporting periods for both server and client.
`expectId` rejects unknown shipped ids. The first month has no previous period.
*/

export {
  type MarketId,
  type RegionId,
  type ProductId,
  type Status,
  type Period,
  MARKET_IDS,
  REGION_IDS,
  PRODUCT_IDS,
  PERIODS,
  LATEST_PERIOD,
  isMarketId,
  isRegionId,
  isProductId,
  isStatus,
  isPeriod,
  previousPeriod,
  expectId,
};

const MARKET_IDS = [
  "us",
  "ca",
  "de",
  "gb",
  "fr",
  "it",
  "es",
  "jp",
  "cn",
  "in",
  "au",
  "br",
  "mx",
] as const;
const REGION_IDS = ["na", "eu", "apac", "latam"] as const;
const PRODUCT_IDS = [
  "veltrix",
  "nuvora",
  "orbispan",
  "calyx",
  "zephyra",
] as const;
const STATUSES = ["on_track", "at_risk", "off_track"] as const;
const PERIODS = [
  "2024-06",
  "2024-07",
  "2024-08",
  "2024-09",
  "2024-10",
  "2024-11",
  "2024-12",
  "2025-01",
  "2025-02",
  "2025-03",
  "2025-04",
  "2025-05",
  "2025-06",
  "2025-07",
  "2025-08",
  "2025-09",
  "2025-10",
  "2025-11",
  "2025-12",
  "2026-01",
  "2026-02",
  "2026-03",
  "2026-04",
  "2026-05",
] as const;
const LATEST_PERIOD = "2026-05" satisfies Period;

type MarketId = (typeof MARKET_IDS)[number];
type RegionId = (typeof REGION_IDS)[number];
type ProductId = (typeof PRODUCT_IDS)[number];
type Status = (typeof STATUSES)[number];
type Period = (typeof PERIODS)[number];

const isOneOf =
  <T extends string>(values: readonly T[]) =>
  (value: string): value is T =>
    values.some((candidate) => candidate === value);

const isMarketId = isOneOf(MARKET_IDS);
const isRegionId = isOneOf(REGION_IDS);
const isProductId = isOneOf(PRODUCT_IDS);
const isStatus = isOneOf(STATUSES);
const isPeriod = isOneOf(PERIODS);

const previousPeriod = (period: Period): Period | null =>
  PERIODS[PERIODS.indexOf(period) - 1] ?? null;

const expectId = <T extends string>(
  value: string,
  is: (v: string) => v is T,
  what: string,
): T => {
  if (!is(value)) throw new Error(`data.json: unknown ${what} "${value}"`);
  return value;
};
