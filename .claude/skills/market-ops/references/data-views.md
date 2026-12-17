# Data views

Start with [Board](../../../../components/desk/board.tsx) and the model for the frame. Keep the server read in the
[page tree](pages.md#where-the-read-lives). Let the client draw, sort and select from the supplied values.

## Data in

[Metrics](../../../../server/metrics.ts) aggregates unrounded dollars by place, product and period. Reuse `metricsOf(scope)`
for one month and `monthlyMetricsOf(scope, periods)` for a span. Sum actuals, forecasts and prior-year dollars before taking
ratios. A mean of monthly percentages gives each month the same weight regardless of revenue.

| Display              | Owner                                                                   | Invariant                                                                                                                                   |
| -------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| KPI cards            | [kpisModel](../../../../server/overview.ts)                             | Read the selected month. Mark its position in the twelve-month sparkline.                                                                   |
| Revenue              | `revenueModel`                                                          | Build points for `windowPeriods(view)`. Carry `selected.index` and `selected.point` and use `windowTotals` for the header.                  |
| Markets and products | `marketsModel`, `productsModel`                                         | Show a selected market among its regional peers. A product's share uses all products in the place.                                          |
| Map and comparisons  | [mapModel, radarModel and heatmapModel](../../../../server/analysis.ts) | Keep the map list in scope, rank against all markets and display the heatmap gap in percentage points.                                      |
| Evidence             | `recordModel`, `bridgeModel`                                            | The record follows the cited scope. The bridge compares the full basket in that place with the previous month and discloses its axis floor. |

- A window ending in May can have March selected. The March KPI and selected bar must agree. The revenue
  header still totals the full window.
- Rank up to three movers by absolute year-over-year change, retaining its sign. Within one market the
  candidates are products. Otherwise they are the markets in scope.
- Limit the heatmap to the map's peers and keep the keyboard target by market and month. Compare two or
  three distinct markets on the radar. Default to regional peers for a region while allowing explicit
  cross-region comparisons. Use `radarSelection` for distinct display and drill targets. Keep the original
  comparison keys in shared links. Rank every series against the full portfolio.
- [`hasSnapshot`](../../../../domain/market-status.ts) limits the dataset's market status and market share to the latest all-products snapshot. Elsewhere
  use `meetsPlan` on unrounded attainment. The radar ranks market share only in that snapshot and omits the axis elsewhere.
- `metricsOf` expects rows for every valid scope. Missing rows there violate a [tested invariant](../../../../tests/metrics.test.ts).
  For a legitimately empty series or filtered list, show a reason and skip mounting the chart. The first month has
  no previous-month comparison. Render that absence explicitly and keep a measured zero visible.

## Figures

Use [format](../../../../domain/format.ts) for labels, tooltips, tables and accessible names. Keep a narrowed `Period`
through `formatPeriod`, `formatPeriodLong` or `formatPeriodTick`. Use `compact` for overview amounts and `dollars`
for exact figures. Pass percentages to `percent` and percentage-point changes to `points`. Format units with `count`.
Round once at display time. Pair a signed change with its comparison and a status with its word and icon.

## Charts

- Keep geometry pure. [Revenue layout](../../../../components/desk/revenue/revenue-layout.ts) spaces ticks by the
  rendered band width and always keeps the selected month. [map-geometry](../../../../components/desk/map/geometry.ts) owns projection and label placement.
  [Scales](../../../../domain/scales.ts) owns map and heatmap thresholds.
  [world](../../../../components/desk/map/world.ts) parses the outlines shared by the plot and its keyboard targets.
- [ECharts](../../../../components/desk/echarts.tsx) renders SVG on the server. Reuse [Spark](../../../../components/desk/spark-chart.tsx) for trends.
  [Market rows](../../../../components/desk/inline-charts.tsx) carry rendered bars and trends into the table.
  Keep raw series on the server. The map receives scoped values and the remaining outline IDs. The radar receives
  all names and IDs, with ranks for the selected series. Its controls follow the latest `radarSelection` from
  `useView` while the plot and table show the last completed board.
  For measured charts, [RevenueFrame](../../../../components/desk/revenue/revenue-frame.tsx) demonstrates the split.
  React measures the container and disconnects its observer on cleanup. [revenueLayout](../../../../components/desk/revenue/revenue-layout.ts)
  positions overlays and ticks using the same scale as the [bars](../../../../components/desk/revenue/revenue-chart.tsx). Use `columnForKey` for keyboard
  moves and `columnLabel` for accessible names.
- Use [theme roles](design.md#tokens-and-utilities) and distinguish series by shape or line style as well as color.
  Keep the selected period legible at the narrowest width.

## Text equivalent

Every chart has a short summary and a table or list built from the same model. Hide decorative drawing from
assistive technology while keeping interactive controls accessible. Give month buttons descriptive labels and
roving focus. Support arrows, Home and End on a heatmap grid. Mirror the selection in the alternative view and
announce view changes through a polite status region.
Give each sparkline a dated trend summary with the range and selected value. On the map, use the same markets,
order and values as the list. Keep a single tab stop, use arrows and Home/End to preview countries, then Enter
or Space to select. Preserve country fills under the selected outline.

The [map focus helpers](../../../../components/desk/map/focus.ts) locate market controls in both the plot and list.
Desk decides when a replacement board can receive focus.

## Tables

- Use a semantic table with a caption, column and row headers with `scope`, stable row keys and tabular figures.
  Align quantities and their headers right. Keep identifiers and labels left. Name units once.
- Put sorting controls in header buttons and set `aria-sort` on the active header. For markets, reuse
  `nextMarketSort` and `visibleRows` in [market-rows](../../../../components/desk/market-rows.ts). Use the
  columns, effective sort and ordered rows returned together by `visibleRows`. Search and row preferences
  belong to the shared URL. Apply them to a copy of the rows without changing financial totals.
- Give row actions a keyboard-operable button or link. Preserve focus and selection when switching views.
  [Verify](verify.md) keyboard use, narrow layouts and agreement between chart, table and record.
