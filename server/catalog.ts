/*
The server catalog indexes market, region and product metadata without exposing the sales series.
Every expected id occurs once. Snapshot shares stay on the server, separate from client metadata.
*/

export {
  catalogFrom,
  catalog,
  marketsOf,
  regionsOf,
  productsOf,
  snapshotShare,
};

import "server-only";
import type { Catalog, Market, Product, Region } from "@domain/catalog";
import data from "@/data.json";
import {
  MARKET_IDS,
  PRODUCT_IDS,
  REGION_IDS,
  expectId,
  isMarketId,
  isPeriod,
  isProductId,
  isRegionId,
  isStatus,
  type MarketId,
} from "@domain/ids";

type Metadata = Pick<typeof data, "markets" | "regions" | "products">;
type CatalogIndex = {
  catalog: Catalog;
  shares: Readonly<Record<MarketId, number>>;
};

function catalogFrom(input: Metadata): CatalogIndex {
  const shares: Partial<Record<MarketId, number>> = {};
  const markets: Market[] = [];
  for (const row of input.markets) {
    const market = marketOf(row);
    shares[market.id] = row.kpis.sharePct;
    markets.push(market);
  }
  const regions = input.regions.map(({ id, name }) => ({
    id: expectId(id, isRegionId, "region"),
    name,
  }));
  const products = input.products.map(({ id, name }) => ({
    id: expectId(id, isProductId, "product"),
    name,
  }));
  const catalog = {
    markets: byId("market", MARKET_IDS, markets),
    regions: byId("region", REGION_IDS, regions),
    products: byId("product", PRODUCT_IDS, products),
  };
  assertComplete("snapshot share", MARKET_IDS, shares);
  return { catalog, shares };
}

function marketOf(row: Metadata["markets"][number]): Market {
  const anomaly = row.kpis.anomalies[0];
  return {
    id: expectId(row.id, isMarketId, "market"),
    name: row.name,
    iso2: row.iso2,
    regionId: expectId(row.regionId, isRegionId, "region"),
    status: expectId(row.kpis.status, isStatus, "status"),
    anomaly: anomaly
      ? {
          period: expectId(anomaly.period, isPeriod, "period"),
          note: anomaly.note,
        }
      : null,
  };
}

function byId<Id extends string, Row extends { id: Id }>(
  name: string,
  ids: readonly Id[],
  rows: readonly Row[],
): Record<Id, Row> {
  const index: Partial<Record<Id, Row>> = {};
  for (const row of rows) {
    if (Object.hasOwn(index, row.id))
      throw new Error(`data.json: duplicate ${name} "${row.id}"`);
    index[row.id] = row;
  }
  assertComplete(name, ids, index);
  return index;
}

function assertComplete<Id extends string, Value>(
  name: string,
  ids: readonly Id[],
  index: Partial<Record<Id, Value>>,
): asserts index is Record<Id, Value> {
  for (const id of ids) {
    if (index[id] === undefined)
      throw new Error(`data.json: missing ${name} "${id}"`);
  }
}

const { catalog, shares } = catalogFrom(data);

const marketsOf = (c: Catalog): Market[] =>
  MARKET_IDS.map((id) => c.markets[id]);
const regionsOf = (c: Catalog): Region[] =>
  REGION_IDS.map((id) => c.regions[id]);
const productsOf = (c: Catalog): Product[] =>
  PRODUCT_IDS.map((id) => c.products[id]);

const snapshotShare = (id: MarketId): number => shares[id];
