/*
The server renders the board for the selected view.

Only the active layout builds models. Client frames receive plain values and the sidebar targets section anchors.

    layoutOf(view)
        |-- evidence  --> cited record and product bridge, regardless of mode
        |-- executive --> monthly KPIs and market overview
        +--> analyst  --> exact figures, radar comparison and gap heatmap
*/

export { Board };

import { BridgeFrame, RecordFrame } from "@desk/evidence";
import { HeatmapFrame } from "@desk/heatmap";
import { Kpis } from "@desk/kpis";
import { MapFrame } from "@desk/map/map";
import { MarketsFrame } from "@desk/markets";
import { ProductsFrame } from "@desk/products";
import { RadarFrame } from "@desk/radar";
import { RevenueFrame } from "@desk/revenue";
import {
  bridgeModel,
  heatmapModel,
  mapModel,
  radarModel,
  recordModel,
} from "@server/analysis";
import {
  kpisModel,
  marketsModel,
  productsModel,
  revenueModel,
} from "@server/overview";
import { sectionId } from "@desk/surface";
import type { View } from "@domain/view";

type Layout = "executive" | "analyst" | "evidence";
const layoutOf = (view: View): Layout =>
  view.evidence ? "evidence" : view.mode;

const Pair = ({
  children,
  overview = false,
}: {
  children: React.ReactNode;
  overview?: boolean;
}) => (
  <div
    className={`grid items-start gap-[var(--board-gap)] ${
      overview
        ? "@min-[720px]/main:grid-cols-[minmax(356px,0.75fr)_1.25fr]"
        : "@min-[720px]/main:grid-cols-2"
    }`}
  >
    {children}
  </div>
);

const Anchor = ({
  to,
  children,
}: {
  to: Parameters<typeof sectionId>[0];
  children: React.ReactNode;
}) => (
  <div id={sectionId(to)} className="min-w-0">
    {children}
  </div>
);

function Board({ view }: { view: View }) {
  const layout = layoutOf(view);
  switch (layout) {
    case "executive":
      return (
        <>
          <Kpis model={kpisModel(view)} />
          <RevenueFrame model={revenueModel(view)} />
          <Pair overview>
            <MapFrame model={mapModel(view)} />
            <Anchor to="products">
              <ProductsFrame model={productsModel(view)} />
            </Anchor>
          </Pair>
          <Anchor to="markets">
            <MarketsFrame model={marketsModel(view)} />
          </Anchor>
        </>
      );
    case "analyst":
      return (
        <>
          <RecordFrame
            model={recordModel(view)}
            title="Figures"
            source={false}
          />
          <RevenueFrame model={revenueModel(view)} />
          <Anchor to="comparisons">
            <Pair>
              <RadarFrame model={radarModel(view)} />
              <MapFrame model={mapModel(view)} compact />
            </Pair>
          </Anchor>
          <HeatmapFrame model={heatmapModel(view)} />
          <Anchor to="markets">
            <MarketsFrame model={marketsModel(view)} dense />
          </Anchor>
          <Anchor to="products">
            <ProductsFrame model={productsModel(view)} />
          </Anchor>
        </>
      );
    case "evidence":
      return (
        <>
          <Anchor to="record">
            <RecordFrame model={recordModel(view)} />
          </Anchor>
          <RevenueFrame model={revenueModel(view)} />
          <Pair>
            <BridgeFrame model={bridgeModel(view)} />
            <MapFrame model={mapModel(view)} compact />
          </Pair>
          <Anchor to="products">
            <ProductsFrame model={productsModel(view)} />
          </Anchor>
        </>
      );
    default:
      return layout satisfies never;
  }
}
