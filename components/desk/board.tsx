/*
The server renders the board for the selected view.

*/

export { Board };

import { Kpis } from "@desk/kpis";
import { MarketsFrame } from "@desk/markets";
import { ProductsFrame } from "@desk/products";
import { RevenueFrame } from "@desk/revenue";
import {
  kpisModel,
  marketsModel,
  productsModel,
  revenueModel,
} from "@server/overview";
import { sectionId } from "@desk/surface";
import type { View } from "@domain/view";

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
      return (
        <>
          <Kpis model={kpisModel(view)} />
          <RevenueFrame model={revenueModel(view)} />
            <Anchor to="products">
              <ProductsFrame model={productsModel(view)} />
            </Anchor>
          <Anchor to="markets">
            <MarketsFrame model={marketsModel(view)} />
          </Anchor>
        </>
      );
}
