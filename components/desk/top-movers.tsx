/*
Top movers drill into a market or toggle a product filter within the selected market.
*/

"use client"

export { TopMovers }

import { Delta } from "@desk/frame"
import { useView } from "@desk/use-view"
import { glideRows } from "@ui/glide-list"
import { ChevronRight } from "@ui/icons"
import { percent } from "@domain/format"
import type { Mover } from "@server/overview"
import { cn } from "@ui/utils"

function TopMovers({ movers }: { movers: readonly Mover[] }) {
  const first = movers[0]
  if (!first) return null
  return (
    <section aria-label="Top movers" className="mt-(--board-gap) flex flex-col gap-1 rounded-frame bg-surface-2 p-1 shadow-ring @min-[52rem]/kpis:flex-row">
      <header className="flex items-center justify-between gap-2 px-3 py-1">
        <h2 className="font-medium">Top movers</h2>
        <span className="text-xs text-ink-2">{first.type === "market" ? "Markets" : "Products"} · YoY</span>
      </header>
      <ol className={cn(glideRows, "flex flex-1 gap-1")}>
        {movers.map((mover, rank) => (
          <li key={rank} className="flex min-w-0 flex-1">
            <MoverButton mover={mover} />
          </li>
        ))}
      </ol>
    </section>
  )
}

function MoverButton({ mover }: { mover: Mover }) {
  const { view, update } = useView()
  const selected = mover.type === "product" && view.product === mover.id
  const select = () => {
    switch (mover.type) {
      case "market":
        return update({ place: { type: "market", id: mover.id } })
      case "product":
        return update({ product: selected ? null : mover.id })
      default:
        return mover satisfies never
    }
  }
  return (
    <button
      type="button"
      data-glide-item
      data-selected={selected || undefined}
      aria-pressed={mover.type === "product" ? selected : undefined}
      onClick={select}
      className={cn(
        "flex w-full flex-col items-start justify-between gap-1 rounded-inset bg-surface px-2 py-2 text-left font-medium shadow-ring pointer-coarse:min-h-11",
        "@min-[40rem]/kpis:flex-row @min-[40rem]/kpis:items-center @min-[40rem]/kpis:px-3"
      )}
    >
      <span>{mover.name}</span>
      <span className="flex w-full items-center justify-between gap-1 @min-[40rem]/kpis:w-auto">
        <Delta value={mover.growth} format={(v) => percent(v, true)} />
        <ChevronRight size={14} aria-hidden className="text-muted" />
      </span>
      <span className="sr-only">revenue year over year. {mover.type === "market" ? "View market" : "Filter by product"}</span>
    </button>
  )
}
