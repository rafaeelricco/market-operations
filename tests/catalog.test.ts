import { expect, test } from "vitest";
import data from "@/data.json";
import { attentionMarketsOf, scopeNameOf } from "@domain/catalog";
import {
  catalog,
  catalogFrom,
  marketsOf,
  snapshotShare,
} from "@server/catalog";
import { snapshotsAt } from "@server/metrics";
import {
  LATEST_PERIOD,
  MARKET_IDS,
  PERIODS,
  PRODUCT_IDS,
  REGION_IDS,
} from "@domain/ids";

test("the literal id lists match data.json in order", () => {
  expect(MARKET_IDS).toEqual(data.markets.map((m) => m.id));
  expect(REGION_IDS).toEqual(data.regions.map((r) => r.id));
  expect(PRODUCT_IDS).toEqual(data.products.map((p) => p.id));
  expect(PERIODS).toEqual(data.meta.periods);
  expect(LATEST_PERIOD).toBe(data.meta.latestPeriod);
});

test.each(["markets", "products", "regions"] as const)(
  "the catalog rejects missing and duplicate %s",
  (key) => {
    const rows = data[key];
    expect(() => catalogFrom({ ...data, [key]: rows.slice(1) })).toThrow(
      /data.json: missing/,
    );
    const duplicate = [...rows.slice(0, 1), ...rows.slice(0, -1)];
    expect(() => catalogFrom({ ...data, [key]: duplicate })).toThrow(
      /data.json: duplicate/,
    );
  },
);

test("a market must reference a known region", () => {
  const markets = data.markets.map((market) => ({ ...market, regionId: "xx" }));
  expect(() => catalogFrom({ ...data, markets })).toThrow(
    'unknown region "xx"',
  );
});

test("zero is a valid snapshot share", () => {
  const markets = data.markets.map((market) => ({
    ...market,
    kpis: { ...market.kpis, sharePct: 0 },
  }));
  expect(catalogFrom({ ...data, markets }).shares.de).toBe(0);
});

test("the catalog carries the snapshot status and the Germany anomaly", () => {
  const counts = Object.groupBy(marketsOf(catalog), (m) => m.status);
  expect(counts.off_track?.map((m) => m.id)).toEqual(["de", "es"]);
  expect(counts.at_risk?.map((m) => m.id)).toEqual(["gb", "fr", "it", "br"]);
  expect(catalog.markets.de.anomaly?.period).toBe("2026-03");
});

test("attention excludes on-track markets and orders by severity then gap", () => {
  const snapshots = snapshotsAt(LATEST_PERIOD);
  const rows = attentionMarketsOf(catalog, snapshots);
  expect(rows.map(({ market }) => market.id)).toEqual([
    "de",
    "es",
    "gb",
    "it",
    "fr",
    "br",
  ]);
  expect(rows.map(({ snapshot }) => snapshot.id)).toEqual(
    rows.map(({ market }) => market.id),
  );
  expect(snapshots.map(({ id }) => id)).toEqual(MARKET_IDS);
});

test("scope labels include the product only when one is selected", () => {
  const place = { type: "market", id: "de" } as const;
  expect(scopeNameOf({ place, product: null }, catalog)).toBe("Germany");
  expect(scopeNameOf({ place, product: "veltrix" }, catalog)).toBe(
    "Germany · Veltrix",
  );
});

test("snapshot shares stay on the server and match each market", () => {
  for (const market of marketsOf(catalog)) {
    expect(market).not.toHaveProperty("sharePct");
    expect(snapshotShare(market.id)).toBe(
      data.markets.find((m) => m.id === market.id)?.kpis.sharePct,
    );
  }
});
