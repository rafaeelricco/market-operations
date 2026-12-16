/*
A breakdown of each product's share of revenue in the selected place.

Selecting a row filters the board to that product. Selecting it again restores all products.
*/

"use client";

export { ProductsFrame };

import { ScrollArea } from "@ui/scroll-area";
import { Delta, Frame } from "@desk/frame";
import { useView } from "@desk/use-view";
import { glideRows } from "@ui/glide-list";
import { compact, dollars, formatPeriod, percent } from "@domain/format";
import type { ProductsModel } from "@server/overview";
import { cn } from "@ui/utils";

function ProductsFrame({ model }: { model: ProductsModel }) {
  const { update } = useView();
  const money = model.exact ? dollars : compact;
  return (
    <Frame
      title="Products"
      flush
      tools={
        <span className="px-3 text-xs text-muted">
          {model.place} · {formatPeriod(model.period)}
        </span>
      }
    >
      <ScrollArea
        orientation="horizontal"
        className={glideRows}
        viewportProps={{ "aria-label": "Product columns" }}
        contentClassName={cn(
          "grid grid-cols-[repeat(2,minmax(max-content,1fr))_repeat(3,max-content)] gap-x-6 whitespace-nowrap",
          "@max-md:grid-cols-[repeat(2,minmax(max-content,1fr))_repeat(2,max-content)] @max-md:gap-x-3",
          "@max-[21.25rem]:gap-x-1.5 @max-[21.25rem]:text-xs",
        )}
      >
        <div
          aria-hidden="true"
          className="col-span-full grid h-8 grid-cols-subgrid items-center rounded-chip bg-surface-2 px-3 text-xs font-medium text-muted"
        >
          <span>Product</span>
          <span className="@max-[21.25rem]:text-end">Share</span>
          <span className="text-end">Revenue</span>
          <span className="text-end">Gap</span>
          <span className="text-end @max-md:hidden">YoY</span>
        </div>
        <div className="col-span-full grid grid-cols-subgrid">
          {model.rows.map((row) => {
            const pressed = model.selected === row.id;
            return (
              <button
                key={row.id}
                type="button"
                data-glide-item
                data-selected={pressed || undefined}
                aria-pressed={pressed}
                aria-label={
                  `${row.name}, ${money(row.actual)}, ${percent(row.share)} of revenue, ${money(row.gap, true)} versus forecast, ${percent(row.growth, true)} year over year. ` +
                  (pressed ? "Clear product filter" : "Filter to this product")
                }
                onClick={() => update({ product: pressed ? null : row.id })}
                className={cn(
                  "relative col-span-full grid h-10 grid-cols-subgrid items-center rounded-chip px-3 text-left focus-visible:-outline-offset-2 @max-md:h-14 @max-md:content-center @max-md:gap-y-0.5",
                  "after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-line last:after:hidden",
                )}
              >
                <span className="font-medium">{row.name}</span>
                <span className="flex items-center justify-end gap-2">
                  <span className="h-2 min-w-0 flex-1 @max-[21.25rem]:hidden">
                    <i
                      className={cn(
                        "block h-full rounded-xs transition-colors",
                        pressed ? "bg-ink" : "bg-line-strong",
                      )}
                      style={{ width: `${row.bar}%` }}
                    />
                  </span>
                  <em className="text-end text-xs text-muted not-italic @min-[21.25rem]:w-11">
                    {percent(row.share)}
                  </em>
                </span>
                <span className="text-end">{money(row.actual)}</span>
                <span className="text-end">
                  <Delta value={row.gap} format={(v) => money(v, true)} />
                </span>
                <span className="text-end @max-md:col-span-full @max-md:text-start @max-md:text-xs">
                  <span className="text-muted @md:hidden">YoY </span>
                  <Delta value={row.growth} format={(v) => percent(v, true)} />
                </span>
              </button>
            );
          })}
        </div>
      </ScrollArea>
    </Frame>
  );
}
