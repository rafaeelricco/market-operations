/*
The catalog supplies names, snapshot metadata and the ranked markets that need attention.
The Desk badge and Attention list both use the latest snapshot, regardless of the selected month.
*/

export {
  type Region,
  type Product,
  type Market,
  type MarketSnapshot,
  type AttentionMarket,
  type Catalog,
  attentionMarketsOf,
  placeNameOf,
  productNameOf,
  scopeNameOf,
};

import type {
  MarketId,
  Period,
  ProductId,
  RegionId,
  Status,
} from "@domain/ids";
import type { Place, Scope } from "@domain/view";

type Region = { id: RegionId; name: string };
type Product = { id: ProductId; name: string };
type Market = {
  id: MarketId;
  name: string;
  iso2: string;
  regionId: RegionId;
  status: Status;
  anomaly: { period: Period; note: string } | null;
};

type MarketSnapshot = {
  id: MarketId;
  name: string;
  regionId: RegionId;
  attainment: number;
  growth: number;
  gap: number;
};

type Catalog = {
  markets: Record<MarketId, Market>;
  regions: Record<RegionId, Region>;
  products: Record<ProductId, Product>;
};

type AttentionMarket = Market & { status: Exclude<Status, "on_track"> };
type AttentionRow = { market: AttentionMarket; snapshot: MarketSnapshot };

const severity: Record<AttentionMarket["status"], number> = {
  off_track: 0,
  at_risk: 1,
};

const attentionMarketsOf = (
  catalog: Catalog,
  snapshots: readonly MarketSnapshot[],
): AttentionRow[] =>
  snapshots
    .map((snapshot) => ({ market: catalog.markets[snapshot.id], snapshot }))
    .filter((row): row is AttentionRow => row.market.status !== "on_track")
    .sort(
      (a, b) =>
        severity[a.market.status] - severity[b.market.status] ||
        a.snapshot.gap - b.snapshot.gap,
    );

const placeNameOf = (place: Place, catalog: Catalog): string => {
  switch (place.type) {
    case "portfolio":
      return "Portfolio";
    case "region":
      return catalog.regions[place.id].name;
    case "market":
      return catalog.markets[place.id].name;
    default:
      return place satisfies never;
  }
};

const productNameOf = (
  product: ProductId | null,
  catalog: Catalog,
): string | null => (product ? catalog.products[product].name : null);

const scopeNameOf = (
  scope: Pick<Scope, "place" | "product">,
  catalog: Catalog,
): string =>
  [placeNameOf(scope.place, catalog), productNameOf(scope.product, catalog)]
    .filter((part) => part !== null)
    .join(" · ");
