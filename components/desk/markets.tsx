/*
The market table shows the watchlist or all markets in scope.

Search, sorting and row selection follow the URL without changing the underlying sales figures.
*/

"use client";

export { MarketsFrame };

import { ScrollArea } from "@ui/scroll-area";
import type { MarketShow, MarketSort } from "@domain/view";
import { Delta, Frame, Spark, MarketStatusMark } from "@desk/frame";
import { useView } from "@desk/use-view";
import { glideRows } from "@ui/glide-list";
import { ArrowUp, Search, SortDownUp } from "@ui/icons";
import { Toggle } from "@ui/toggle";
import { compact, count, dollars, formatPeriod, percent } from "@domain/format";
import type { MarketRow, MarketsModel } from "@server/overview";
import {
  DEFAULT_SORT,
  MARKET_LABELS,
  effectiveMarketSort,
  marketColumns,
  nextMarketSort,
  visibleRows,
} from "@desk/market-rows";
import { cn } from "@ui/utils";

const SHOWS = ["Watchlist", "All"] as const satisfies readonly MarketShow[];

function MarketsFrame({
  model,
  dense = false,
}: {
  model: MarketsModel;
  dense?: boolean;
}) {
  const { view, update } = useView();
  const show = view.show ?? (dense ? "All" : "Watchlist");
  const query = view.search;
  const columns = marketColumns(dense, model.snapshot);
  const sort = effectiveMarketSort(view.sort ?? DEFAULT_SORT, columns);
  const rows = visibleRows(model.rows, { show, query, sort });

  const toggle = (row: MarketRow) =>
    update({
      place:
        model.selected === row.id
          ? { type: "region", id: row.regionId }
          : { type: "market", id: row.id },
    });

  return (
    <Frame
      title={model.title}
      flush
      className="@container/markets"
      toolsClassName="@max-[30rem]/markets:w-full"
      tools={
        <>
          <label className="inline-flex h-7 w-42 min-w-0 items-center gap-2 rounded-control bg-surface px-2 text-muted shadow-ring focus-within:ring-1 focus-within:ring-ink-2 @max-xl/markets:w-33 @max-[30rem]/markets:flex-1 pointer-coarse:h-8">
            <Search
              size={14}
              aria-hidden
              className="@max-[23rem]/markets:hidden"
            />
            <input
              type="search"
              placeholder="Filter markets"
              aria-label="Filter markets by name"
              value={query}
              onChange={(event) => update({ search: event.target.value })}
              className="h-full min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
            />
          </label>
          <Toggle
            label="Rows"
            values={SHOWS}
            value={show}
            onChange={(show) => update({ show })}
            className="@max-[23rem]/markets:[&_button]:px-2 pointer-coarse:[&_button]:h-7"
          />
        </>
      }
    >
      <ScrollArea
        orientation="both"
        className={cn(glideRows, "max-md:max-h-[68dvh]")}
        viewportClassName="scroll-pl-42 scroll-pt-8"
        viewportProps={{ "aria-label": "Market columns" }}
      >
        <table className="w-full border-separate border-spacing-0 tabular-nums">
          <caption className="sr-only">
            {rows.length} {rows.length === 1 ? "market" : "markets"}
            {show === "Watchlist" ? " needing attention" : ""},{" "}
            {formatPeriod(model.period)}, sorted by {MARKET_LABELS[sort.key]}{" "}
            {sort.direction}
          </caption>
          <thead>
            <tr className="*:sticky *:top-0 *:z-10 *:h-8 *:bg-surface-2 *:px-3 *:text-xs *:font-medium *:whitespace-nowrap *:text-muted *:first:left-0 *:first:z-20 *:first:rounded-l-chip *:last:rounded-r-chip">
              {columns.map((key) => (
                <SortHeader
                  key={key}
                  label={MARKET_LABELS[key]}
                  align={key === "name" ? "start" : "end"}
                  direction={sort.key === key ? sort.direction : undefined}
                  onSort={() => update({ sort: nextMarketSort(sort, key) })}
                />
              ))}
              <th scope="col" className="w-22 text-start">
                12 months
              </th>
              <th scope="col" className="text-start">
                {model.snapshot ? "Status" : "Plan"}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const selected = model.selected === row.id;
              return (
                <tr
                  key={row.id}
                  aria-current={selected || undefined}
                  className={cn(
                    "*:px-3 *:text-end *:whitespace-nowrap",
                    dense ? "*:h-8.5" : "*:h-10",
                  )}
                >
                  <th
                    scope="row"
                    className={cn(
                      "sticky left-0 z-10 text-start! font-medium",
                      !selected && "bg-surface",
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggle(row)}
                      className="inline-flex h-8 items-center gap-2 focus-visible:-outline-offset-1"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "inline-grid h-5 w-6.5 flex-none place-items-center rounded-chip font-display text-xs font-semibold",
                          selected
                            ? "bg-lime text-lime-ink"
                            : "bg-recessed text-ink-2",
                        )}
                      >
                        {row.iso2}
                      </span>
                      {row.name}
                    </button>
                  </th>
                  <td>{compact(row.actual)}</td>
                  {dense && <td>{compact(row.forecast)}</td>}
                  <td>
                    <Delta value={row.gap} format={(v) => compact(v, true)} />
                  </td>
                  {dense && <td>{compact(row.priorYear)}</td>}
                  <td>
                    <Delta
                      value={row.growth}
                      format={(v) => percent(v, true)}
                    />
                  </td>
                  <td>
                    <Attainment row={row} />
                  </td>
                  {dense && <td>{count(row.units)}</td>}
                  {dense && row.marketShare !== null && (
                    <td>{percent(row.marketShare)}</td>
                  )}
                  <td className="text-start!">
                    <Spark
                      label={`${row.name} revenue`}
                      values={row.spark}
                      format={dollars}
                      period={model.period}
                      selected={model.sparkSelected}
                      width={64}
                      height={22}
                      area={false}
                    />
                  </td>
                  <td className="text-start!">
                    <MarketStatusMark status={row.status} />
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={columns.length + 2}
                  className="h-18 text-center text-muted"
                >
                  {query.trim()
                    ? `No market matches “${query.trim()}”`
                    : "No market needs attention"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollArea>
    </Frame>
  );
}

function SortHeader({
  label,
  align,
  direction,
  onSort,
}: {
  label: string;
  align: "start" | "end";
  direction: MarketSort["direction"] | undefined;
  onSort: () => void;
}) {
  return (
    <th
      scope="col"
      aria-sort={direction}
      className={cn(
        align === "start" ? "text-start" : "text-end",
        direction && "text-ink",
      )}
    >
      <button
        type="button"
        onClick={onSort}
        className="group inline-flex h-6 items-center gap-1"
      >
        {label}
        {direction ? (
          <ArrowUp
            size={14}
            aria-hidden
            className={cn(
              "text-ink",
              direction === "descending" && "rotate-180",
            )}
          />
        ) : (
          <SortDownUp
            size={14}
            aria-hidden
            className="text-ink-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        )}
      </button>
    </th>
  );
}

function Attainment({ row }: { row: MarketRow }) {
  return (
    <span className="inline-flex items-center justify-end gap-2">
      <i
        aria-hidden="true"
        className="relative h-1 w-9 overflow-hidden rounded-xs bg-recessed"
      >
        <span
          className={cn(
            "absolute inset-y-0 left-0 rounded-xs",
            row.attainment < 100 ? "bg-negative" : "bg-ink-2",
          )}
          style={{ width: `${row.fill * 100}%` }}
        />
        <span className="absolute inset-y-0 left-1/2 w-px bg-surface" />
      </i>
      {percent(row.attainment)}
    </span>
  );
}
