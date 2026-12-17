/*
The server renders the board for the selected view.

Only the active layout builds models. Client frames receive the models and server-rendered charts.

    layoutOf(view)
        |-- evidence  --> cited record and product bridge, regardless of mode
        |-- executive --> monthly KPIs and market overview
        +--> analyst  --> exact figures, radar comparison and gap heatmap
*/

export { Board }

import { RecordFrame } from "@desk/evidence"
import { Heatmap } from "@desk/heatmap/heatmap-chart"
import { Markets, Products, ProductBridge } from "@desk/inline-charts"
import { Geography } from "@desk/map/map-chart"
import { Kpis } from "@desk/kpis"
import { Radar } from "@desk/radar/radar-chart"
import { Revenue } from "@desk/revenue/revenue-chart"
import { bridgeModel, heatmapModel, mapModel, radarModel, recordModel } from "@server/analysis"
import { kpisModel, marketsModel, productsModel, revenueModel } from "@server/overview"
import { sectionId } from "@desk/surface"
import type { View } from "@domain/view"

type Layout = "executive" | "analyst" | "evidence"
const layoutOf = (view: View): Layout => (view.evidence ? "evidence" : view.mode)

const Pair = ({ children, overview = false }: { children: React.ReactNode; overview?: boolean }) => (
  <div className={`grid items-start gap-(--board-gap) ${overview ? "@min-[720px]/main:grid-cols-[minmax(356px,0.75fr)_1.25fr]" : "@min-[720px]/main:grid-cols-2"}`}>{children}</div>
)

const Anchor = ({ to, children }: { to: Parameters<typeof sectionId>[0]; children: React.ReactNode }) => (
  <div id={sectionId(to)} className="min-w-0">
    {children}
  </div>
)

function Board({ view }: { view: View }) {
  const layout = layoutOf(view)
  switch (layout) {
    case "executive":
      return (
        <>
          <Kpis model={kpisModel(view)} />
          <Revenue model={revenueModel(view)} />
          <Pair overview>
            <Geography model={mapModel(view)} />
            <Anchor to="products">
              <Products model={productsModel(view)} />
            </Anchor>
          </Pair>
          <Anchor to="markets">
            <Markets model={marketsModel(view)} />
          </Anchor>
        </>
      )
    case "analyst":
      return (
        <>
          <RecordFrame model={recordModel(view)} source={false} />
          <Revenue model={revenueModel(view)} />
          <Anchor to="comparisons">
            <Pair>
              <Radar model={radarModel(view)} />
              <Geography model={mapModel(view)} compact />
            </Pair>
          </Anchor>
          <Heatmap model={heatmapModel(view)} />
          <Anchor to="markets">
            <Markets model={marketsModel(view)} dense />
          </Anchor>
          <Anchor to="products">
            <Products model={productsModel(view)} />
          </Anchor>
        </>
      )
    case "evidence":
      return (
        <>
          <Anchor to="record">
            <RecordFrame model={recordModel(view)} />
          </Anchor>
          <Revenue model={revenueModel(view)} />
          <Pair>
            <ProductBridge model={bridgeModel(view)} />
            <Geography model={mapModel(view)} compact />
          </Pair>
          <Anchor to="products">
            <Products model={productsModel(view)} />
          </Anchor>
        </>
      )
    default:
      return layout satisfies never
  }
}
