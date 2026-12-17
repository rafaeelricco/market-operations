/*
A keyboard grid of forecast gaps by market and month.

Arrow keys, Home and End move focus within the grid. Activating a cell selects its market and month together.
The tab stop follows those identities across changes to the visible rows and columns.
Only a selection, window change or resize reveals the reporting period again after a manual swipe.
*/

"use client"

export { HeatmapFrame }

import { ScrollArea, revealColumn } from "@ui/scroll-area"
import { hasModifier } from "@ui/kbd"
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { Frame } from "@desk/frame"
import { useView } from "@desk/use-view"
import { HEAT_STEPS, type HeatStep } from "@domain/scales"
import type { HeatRow, HeatmapModel } from "@server/analysis"
import { formatPeriodLong, formatPeriodTick, points } from "@domain/format"
import type { MarketId, Period } from "@domain/ids"
import { cn } from "@ui/utils"

const STEP_TEXT: Record<HeatStep, string> = {
  0: "text-surface",
  1: "text-ink",
  2: "text-negative",
  3: "text-ink-2",
  4: "text-positive",
  5: "text-ink",
  6: "text-surface",
}

type Cell = { row: number; col: number }
type FocusedCell = { market: MarketId; period: Period }

const heatMove = (key: string, at: Cell, rows: number, cols: number): Cell | null => {
  const clamp = (row: number, col: number): Cell => ({
    row: Math.max(0, Math.min(rows - 1, row)),
    col: Math.max(0, Math.min(cols - 1, col)),
  })
  switch (key) {
    case "ArrowUp":
      return clamp(at.row - 1, at.col)
    case "ArrowDown":
      return clamp(at.row + 1, at.col)
    case "ArrowLeft":
      return clamp(at.row, at.col - 1)
    case "ArrowRight":
      return clamp(at.row, at.col + 1)
    case "Home":
      return clamp(at.row, 0)
    case "End":
      return clamp(at.row, cols - 1)
    default:
      return null
  }
}

function HeatmapFrame({ model, strips, colors }: { model: HeatmapModel; strips: Partial<Record<MarketId, ReactNode>>; colors: Record<HeatStep, string> }) {
  const { update } = useView()
  const id = useId()
  const stripId = (market: MarketId) => `${id}-${market}`
  const viewport = useRef<HTMLDivElement>(null)
  const table = useRef<HTMLTableElement>(null)
  const [focused, setFocused] = useState<FocusedCell | null>(null)
  const rows = model.groups.flatMap((g) => g.rows)
  const cols = model.periods.length
  const selectedColumn = model.periods.indexOf(model.period)
  const tabbableMarket = rows.find((row) => row.id === focused?.market)?.id ?? model.selected ?? rows[0]?.id
  const tabbablePeriod = focused && model.periods.includes(focused.period) ? focused.period : model.period

  useLayoutEffect(() => {
    const area = viewport.current
    const grid = table.current
    const column = grid?.tHead?.rows[0]?.cells[selectedColumn + 1]
    if (!area || !grid || !column) return
    const reveal = () => {
      revealColumn(area, column, 48)
      const picked = grid.querySelector('[aria-pressed="true"]')
      if (!picked || area.scrollHeight <= area.clientHeight) return
      const bounds = area.getBoundingClientRect()
      const rect = picked.getBoundingClientRect()
      if (rect.top < bounds.top + 32) area.scrollTop += rect.top - bounds.top - 32
      else if (rect.bottom > bounds.bottom - 4) area.scrollTop += rect.bottom - bounds.bottom + 4
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(area)
    observer.observe(grid)
    return () => observer.disconnect()
  }, [model.period, model.selected, cols, selectedColumn])

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, at: Cell) {
    if (hasModifier(event)) return
    const next = heatMove(event.key, at, rows.length, cols)
    if (!next) return
    event.preventDefault()
    table.current?.querySelector<HTMLButtonElement>(`[data-cell="${next.row}-${next.col}"]`)?.focus()
  }

  function select(market: MarketId, period: Period) {
    update({ place: { type: "market", id: market }, period, evidence: false })
  }

  return (
    <Frame title="Forecast gap by month" flush tools={<span className="pr-3 text-xs text-muted">Actual vs forecast, percentage points</span>}>
      <svg aria-hidden="true" className="absolute size-0">
        <defs>
          {rows.map((row) => (
            <g key={row.id} id={stripId(row.id)}>
              {strips[row.id]}
            </g>
          ))}
        </defs>
      </svg>
      <ScrollArea
        orientation="both"
        className="max-md:max-h-[68dvh]"
        viewportClassName="scroll-pl-32 scroll-pt-8"
        viewportProps={{
          ref: viewport,
          tabIndex: -1,
          "aria-label": "Forecast gap grid",
        }}
      >
        <table ref={table} aria-label="Forecast gap by market and month. Arrow keys move between cells." className="w-full border-separate border-spacing-0.5 text-xs">
          <thead className="sticky top-0 z-30 bg-surface">
            <tr>
              <th scope="col" className="sticky left-0 z-20 h-7 bg-surface pl-2 text-left font-medium text-muted">
                Market
              </th>
              {model.periods.map((p, i) => (
                <th
                  key={p}
                  scope="col"
                  aria-label={formatPeriodLong(p)}
                  aria-current={p === model.period ? "date" : undefined}
                  className="h-7 px-0.5 text-center font-medium whitespace-nowrap text-muted"
                >
                  <span className={cn(p === model.period && "rounded-chip bg-lime px-2 py-0.5 font-semibold text-lime-ink")}>{formatPeriodTick(p, i === 0)}</span>
                </th>
              ))}
            </tr>
          </thead>
          {model.groups.map((group) => (
            <tbody key={group.id}>
              <tr>
                <th scope="rowgroup" colSpan={cols + 1} className="h-7 pt-2 text-left font-medium text-muted">
                  <span className="sticky left-0 inline-block pl-2">{group.name}</span>
                </th>
              </tr>
              {group.rows.map((row) => (
                <HeatmapRow
                  key={row.id}
                  row={row}
                  index={rows.indexOf(row)}
                  stripId={strips[row.id] ? stripId(row.id) : null}
                  model={model}
                  tabbablePeriod={row.id === tabbableMarket ? tabbablePeriod : null}
                  onFocusCell={setFocused}
                  onMove={moveFocus}
                  onSelect={select}
                />
              ))}
            </tbody>
          ))}
        </table>
      </ScrollArea>
      <div aria-hidden="true" className="flex flex-wrap items-center gap-1 px-2 pt-3 pb-2 text-xs text-muted">
        <span className="mr-1">Below plan</span>
        {HEAT_STEPS.map((step) => (
          <i key={step} className="h-2.5 w-4.5 rounded-xs" style={{ backgroundColor: colors[step] }} />
        ))}
        <span className="ml-1">Above plan</span>
        <span className="ml-auto">−5 · −2 · −0.5 · +0.5 · +2 · +5</span>
      </div>
    </Frame>
  )
}

function HeatmapRow({
  row,
  index,
  stripId,
  model,
  tabbablePeriod,
  onFocusCell,
  onMove,
  onSelect,
}: {
  row: HeatRow
  index: number
  stripId: string | null
  model: HeatmapModel
  tabbablePeriod: Period | null
  onFocusCell: (cell: FocusedCell) => void
  onMove: (event: KeyboardEvent<HTMLButtonElement>, at: Cell) => void
  onSelect: (market: MarketId, period: Period) => void
}) {
  const picked = row.id === model.selected
  return (
    <tr>
      <th scope="row" className={cn("sticky left-0 z-20 bg-surface pr-3 pl-2 text-left whitespace-nowrap", picked ? "font-semibold text-ink" : "font-normal text-ink-2")}>
        {row.name}
      </th>
      {row.cells.map((cell, col) => {
        const at = { row: index, col }
        const label = points(cell.gap)
        return (
          <td key={cell.period} className="relative p-0">
            {stripId && (
              <svg
                aria-hidden="true"
                viewBox={`${col * 10 + 1} 1 8 8`}
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 size-full overflow-hidden rounded-chip forced-colors:hidden"
              >
                <use href={`#${stripId}`} />
              </svg>
            )}
            <button
              type="button"
              data-cell={`${index}-${col}`}
              tabIndex={tabbablePeriod === cell.period ? 0 : -1}
              aria-pressed={picked && cell.period === model.period}
              aria-label={`${row.name}, ${formatPeriodLong(cell.period)}, ${label} versus forecast`}
              onFocus={() => onFocusCell({ market: row.id, period: cell.period })}
              onKeyDown={(event) => onMove(event, at)}
              onClick={() => onSelect(row.id, cell.period)}
              className={cn(
                "relative grid h-6.5 w-full min-w-10 place-items-center rounded-chip px-1 font-medium whitespace-nowrap tabular-nums transition-shadow hover:inset-ring hover:inset-ring-ink/45 focus-visible:outline-offset-1",
                stripId ? STEP_TEXT[cell.step] : "text-ink",
                "aria-pressed:z-10 aria-pressed:ring-2 aria-pressed:ring-ink aria-pressed:ring-offset-2 aria-pressed:ring-offset-surface"
              )}
            >
              {label}
            </button>
          </td>
        )
      })}
    </tr>
  )
}
