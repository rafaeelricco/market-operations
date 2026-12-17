---
name: market-operations-design-system
description: Build commercial analytics and evidence-linked copilot interfaces for Market Operations in HTML, CSS or JSX. Covers the Desk visual system, its tokens, component rules, interaction states and evidence behavior.
metadata:
  version: 2026-12-16
  source: Market Operations starter data and the Desk prototype, 2026-12-16
alwaysApply: false
applyTo: "**/*.{html,css,jsx,tsx,vue,svelte}"
---

# Market Operations design system reference

**Gray frames holding white work surfaces, graphite type and controls, tabular figures, and one lime accent that only ever means “selected” or “cited”.** A commercial director starts from what needs attention, asks why, and lands on the exact sales record behind the answer. An analyst keeps that selection and tests it against peer markets, months and products.

| System  | Source                                     | Character                                                                                 |
| ------- | ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Product | Market Operations · Executive              | A monthly review: KPI cards, revenue against forecast, the map and a watchlist            |
| Product | Market Operations · Analyst                | The same selection with exact figures, a radar comparison, a gap heatmap and dense tables |
| Copilot | Starter answers and resolved sales records | Short answers, a confidence label, numbered sources and a computed check                  |

## Direction

| Line      | Decision                                                                                                                                                                                                                                |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product   | A monthly commercial review in which every copilot answer resolves to sales records                                                                                                                                                     |
| Character | A careful analyst: precise, quiet and explicit about what the data cannot explain                                                                                                                                                       |
| World     | Kravio’s layered shell and compact cards, Attio and Mercury’s restraint, Hex’s in-context chat, Plausible’s legible charts                                                                                                              |
| Moments   | The director sees the portfolio met forecast while six markets need attention. Explain on Germany streams an answer. Source 2 opens March 2026 with the record, the bar, the map and the product bridge all pointing at the same month. |
| Signature | The lime citation. One mark links the sentence, the record row, the chart month and the selected map outline.                                                                                                                           |

**Avoid** colored side stripes on any surface, rainbow KPIs, gradients, glass, heavy shadows, sparkles, emoji, uppercase eyebrow labels, decorative pills and identical cards with nothing to compare. Never title an answer “AI response”. Name its scope instead.

## When to use this reference

Use it for the take-home dashboard, market and product drill-downs, comparisons, alert settings and the copilot. It covers the light product interface only. No dark theme or marketing system has been specified.

## Install

The prototype uses React 19, TypeScript and local variable fonts. Every rule lives in `design/prototypes/market-operations/desk/desk.css` and is scoped to a `.desk` root, so it can sit beside shadcn/ui or the starter app without leaking. Copy the token block at the end of this file onto that root. The two `@font-face` rules at the top of `desk.css` load Latin Inter and Geist from Fontsource.

```css
.desk {
  font: 450 13px/1.5 var(--dk-font);
  font-feature-settings: "cv11", "ss01";
  font-variant-numeric: tabular-nums;
}
.desk :is(button, input, select, textarea) {
  font: inherit;
  color: inherit;
}
.desk :is(h1, .kpi-value, .figure-value) {
  font-family: var(--dk-display);
}
```

The app already depends on `@fontsource-variable/geist`, `@fontsource-variable/inter`, `reicon-react`, `zod`, `react-hook-form` and `@hookform/resolvers`. Elsewhere, install them with `pnpm add` under the same names.

## Review the prototype

Run `pnpm design` and open [the prototype](http://127.0.0.1:4176/prototypes/market-operations/). R remounts it to replay streaming and motion. ⌘K or Ctrl+K opens the market jump menu. `pnpm design:export` builds `out/market-operations-desk.html` for offline review. The local server keeps the view in the query string. The offline file uses the fragment, so navigation stays inside that file.

| Parameter                      | Effect                                             |
| ------------------------------ | -------------------------------------------------- |
| `mode=analyst`                 | Opens Analyst mode                                 |
| `market=de` or `region=europe` | Scopes every frame to a market or region           |
| `product=veltrix`              | Scopes to one product                              |
| `period=2026-03`               | Selects a month                                    |
| `months=6` or `24`             | Sets the revenue window. 12 is the default.        |
| `compare=cn`                   | Sets the radar’s comparison market                 |
| `metric=growth`                | Colors the map by YoY growth instead of attainment |
| `evidence=1`                   | Opens the evidence board for the selected scope    |
| `fail=1`                       | Makes every alert save fail, to show the rollback  |

[Open the Germany evidence directly](http://127.0.0.1:4176/prototypes/market-operations/?market=de&period=2026-03&evidence=1).

## Usage rules

1. Keep the interface about 95% neutral. Graphite is for primary actions and selected segments. Lime marks selection and citation only, never performance, and always carries lime ink, never white text.
2. Group content in frames: a recessed #F7F7F7 surface with a faint hatched header and a white inset 4px in. Corners are concentric: frame 14, inset 10, controls 8, chips 6.
3. Separate with 1px neutral rings and spacing. Shadows belong to floating layers only: the panel over the sheet, popovers, dialogs and the command menu.
4. Every amount names its comparison: “+$102K vs forecast”, “+$765K vs Apr”. Signs are true minus and plus. Performance pairs color with a sign, a word or a Reicon shape.
5. Use Geist 500 for the page title and figures, Inter for everything else. Keep tracking at 0 below 20px.
6. Spacing follows the 4px grid. Controls are 32px, compact controls 28px. Icons are 16px, or 14px in dense rows and chips.
7. Put pointer-only hover effects inside `@media (hover:hover) and (pointer:fine)`. Keep keyboard focus visible at 2px. Reduced motion keeps feedback and removes travel.
8. Show each figure once per view. The KPI row shows the selected month. The revenue header totals the visible window.

## Colors

| Role           | Token                                 | Value              | Use                                                                                                                       |
| -------------- | ------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Canvas         | `--dk-canvas`                         | #F5F5F4            | Application background behind the sidebar, sheet and panel                                                                |
| Surface        | `--dk-surface`                        | #FFFFFF            | The sheet, frame insets, inputs                                                                                           |
| Secondary      | `--dk-surface-2`                      | #F7F7F7            | Frame shells, answer data checks, the composer shell                                                                      |
| Recessed       | `--dk-recessed`                       | #F0F0EF            | Segmented control tracks, user questions                                                                                  |
| Divider        | `--dk-line`                           | #E8E8E6            | Rings and row dividers                                                                                                    |
| Strong divider | `--dk-line-strong`                    | #DADAD7            | Dashed record rules, axis baselines, control rings                                                                        |
| Ink            | `--dk-ink`                            | #151517            | Headings, figures, primary text                                                                                           |
| Secondary ink  | `--dk-ink-2`                          | #5E6065            | Notes, legends, table labels                                                                                              |
| Muted          | `--dk-muted`                          | #6B6D72            | Axis text, captions. Darker than the brief’s #73757A so it passes 4.5:1 on the canvas.                                    |
| Action         | `--dk-action`                         | #191A1D            | Primary buttons, selected segments, the selected bar                                                                      |
| Graphite       | `--dk-graphite`                       | #272729            | Brand tile, raised dark surfaces                                                                                          |
| Selected       | `--dk-selected`                       | #EDEEEB            | Current navigation item, pressed rows                                                                                     |
| Lime           | `--dk-lime`                           | #D4FA64            | Selected chart chip and forecast tick, selected map outline, radar primary vertices, heatmap column chip, active citation |
| Soft lime      | `--dk-lime-soft`                      | #EFFBCF            | Selected market row, selected feed tile                                                                                   |
| Lime ink       | `--dk-lime-ink`                       | #28340D            | Text and icons on lime                                                                                                    |
| Positive       | `--dk-positive` on `--dk-positive-bg` | #44745C on #EAF3ED | Above forecast, growth                                                                                                    |
| Negative       | `--dk-negative` on `--dk-negative-bg` | #A94B40 on #F9ECE9 | Below forecast, decline, off track                                                                                        |
| Warning        | `--dk-warning` on `--dk-warning-bg`   | #96631F on #FAF1DF | At risk                                                                                                                   |
| Bars           | `--dk-bar-top` to `--dk-bar-bottom`   | #DCDCD8 to #ECECEA | Unselected revenue bars                                                                                                   |
| Land           | `--dk-land`                           | #E4E4E1            | Countries outside the scope                                                                                               |

The heatmap uses seven diverging steps and the map five, between the negative and positive hues with a neutral middle. Heatmap cells print their value. The map’s list view gives the exact figure.

## Typography

| Role                         | Font  | Size / line | Weight  | Tracking |
| ---------------------------- | ----- | ----------- | ------- | -------- |
| Page title                   | Geist | 28 / 1.15   | 500     | −0.025em |
| Chart figure                 | Geist | 30 / 1.1    | 500     | −0.025em |
| KPI value                    | Geist | 28 / 1.1    | 500     | −0.025em |
| Record value                 | Geist | 20 / 1.25   | 500     | −0.015em |
| Brand                        | Geist | 14 / 1.2    | 600     | −0.01em  |
| UI and tables                | Inter | 13 / 1.5    | 450     | 0        |
| Frame heading                | Inter | 13 / 1.3    | 500     | 0        |
| Labels, notes, legends       | Inter | 12          | 450–500 | 0        |
| Axes, map key, heatmap cells | Inter | 11          | 450–500 | 0        |

Numbers are tabular everywhere. Right-align amounts in tables. Use compact USD in the overview ($22.85M) and whole dollars in evidence ($22,850,419). Round once at display time and normalize negative zero to 0.0.

## Layout

| Width         | Shell                               | Panel                                                               |
| ------------- | ----------------------------------- | ------------------------------------------------------------------- |
| 1360px and up | 208px sidebar, sheet, 336px panel   | Docked, collapsible                                                 |
| 1100–1359px   | 60px icon rail, sheet, panel        | Docked                                                              |
| 768–1099px    | Rail and sheet                      | Opens over the sheet from a Copilot button with the attention count |
| Below 768px   | Sheet only. Navigation is a drawer. | Full-height sheet over the page                                     |

Frames reflow on the sheet’s own width with container queries. Below 900px the record grid has three columns. Below 720px the KPI cards sit in two columns and paired frames stack. Below 480px the title drops to 24px, KPI values to 22px and the record grid to two columns. Below 768px the mode switch shows icons only.

## Elevation and shape

| Token            | Value                      | Use                                               |
| ---------------- | -------------------------- | ------------------------------------------------- |
| `--dk-r-frame`   | 14px                       | Sheet, panel, frames, dialogs                     |
| `--dk-r-inset`   | 10px                       | The white inset of a frame, the composer          |
| `--dk-r-control` | 8px                        | Buttons, selects, segmented controls              |
| `--dk-r-small`   | 6px                        | Chips, tags, citation marks, heatmap cells        |
| `--dk-ring`      | 1px divider ring           | Frames and controls at rest                       |
| `--dk-raised`    | Ring plus a 1px shadow     | The selected segment, the current navigation item |
| `--dk-floating`  | Ring plus a soft 16px drop | Floating panel, popovers, dialogs, command menu   |

A nested corner equals the outer corner minus the inset: 14 − 4 = 10.

## Motion

| Token        | Value                     | Use                                   |
| ------------ | ------------------------- | ------------------------------------- |
| `--dk-ease`  | cubic-bezier(.2, 0, 0, 1) | All transitions                       |
| `--dk-fast`  | 120ms                     | Hover, press, color                   |
| `--dk-shift` | 200ms                     | Segment and list highlights, tooltips |
| `--dk-panel` | 260ms                     | Panel and drawer                      |

When the mode or evidence changes, the frames fade and rise 8px over 360ms, each 40ms after the one before. Segmented controls and lists glide a single highlight. Streaming text shows a caret. With reduced motion, highlights and the board change instantly and scrolling jumps instead of smoothing.

## Components

These recipes describe the Desk prototype. The linked files point to the corresponding app components. See [the implementation guide](design.md#components) for the current controls.

### Shell

[Desk](../../../../components/desk/desk.tsx) and [navigation](../../../../components/desk/navigation.tsx). The sidebar holds the brand mark, search (⌘K), Workspace and Monitor groups, Settings and the user. Attention and Copilot in the sidebar toggle the panel and show `aria-pressed`. The header holds the breadcrumb, the Executive / Analyst switch and Copy link. The page head holds the title, scope line, market, product and month selects, and Set alert. Settings sets figures to Compact or Exact and tables to Comfortable or Dense.

### Frame

[Frame](../../../../components/desk/frame.tsx). A section with a hatched header (title, optional icon, tools on the right) and a white inset body. `flush` removes the inset padding for tables. Never add a colored edge. Selection shows inside the content.

### KPI cards

[Kpis](../../../../components/desk/kpis.tsx). Revenue, attainment and year-over-year growth mark the selected month on their sparklines and describe the dated trend in the accessible name. Attainment and growth draw their baselines. The attention card summarizes market status.

### Revenue performance

[RevenueFrame](../../../../components/desk/revenue/revenue-frame.tsx). Bars rise from zero. The selected month is graphite with a lime chip naming the month and amount. Forecast is a tick, prior year a ring. An aligned strip below shows the gap to forecast. 6M, 12M and 24M set the window. Columns are buttons with roving focus and labels such as “Mar 2026, actual $1,211,930”. The table toggle swaps the chart for the same values as a table.

### Geography

[MapFrame](../../../../components/desk/map/map-frame.tsx). Each country in scope takes the attainment or growth fill. Selecting one frames its region and outlines the market. The map and the ranked list expose the same values and open the same market.

### Markets and products

[MarketsFrame](../../../../components/desk/markets.tsx) and [ProductsFrame](../../../../components/desk/products.tsx). Markets has Watchlist and All, search, sortable headers with `aria-sort`, an attainment bar, a 12-month sparkline with a text equivalent and a status glyph with its word. Dense tables add forecast, prior year, units and market share. Clicking a product row filters by it, and clicking again clears it.

### Analyst comparisons

[RadarFrame](../../../../components/desk/radar/radar-frame.tsx) and [HeatmapFrame](../../../../components/desk/heatmap/heatmap-frame.tsx). The radar compares two or three markets by global rank on revenue, YoY, attainment, units and market share, with #1 at the edge. Market share appears only in the latest all-products snapshot. The heatmap prints signed forecast gaps in percentage points for the selected region’s peers. Arrow keys, Home and End move focus through the grid.

### Evidence

[`RecordFrame` and `BridgeFrame`](../../../../components/desk/evidence.tsx). The record shows actual, forecast, gap, prior year, units and change on the previous month in whole dollars, with a provenance line and a Source data tag. The bridge walks the previous month to the selected month product by product and states its axis floor.

### Attention feed and copilot

[Panel](../../../../components/desk/panel.tsx), [Attention](../../../../components/desk/attention.tsx) and [Conversation](../../../../components/desk/copilot/conversation.tsx). The feed lists off-track and at-risk markets with All / Off track / At risk filters, each with its gap, growth and an Explain action. Explain asks a question about that market in the copilot. An answer shows a Copilot label with its scope and confidence, the streamed text with numbered citations, a computed check against the records, then the cited Sales records as rows. The composer offers one question for the current view. Tab accepts it, Enter sends, and Stop interrupts. Follow-ups never repeat a question already asked.

### Alerts

[AlertSheet](../../../../components/desk/alerts/alert-sheet.tsx). A dialog built with React Hook Form and Zod: scope, measure, direction, threshold with per-measure ranges and frequency. A live preview lists the markets that would trigger now. Saving is optimistic. A failed save withdraws the rule, explains why and keeps the draft for Retry.

### Command menu

[CommandMenu](../../../../components/desk/command-menu.tsx). ⌘K or Ctrl+K opens it, including on non-Latin layouts. Markets below forecast come first. Every word of the query must match the name, region, status or ISO code. Up and Down wrap. Enter runs the row. Escape or a click outside closes it and restores focus.

## Evidence behavior and edge cases

### The Germany walkthrough

1. Open [the portfolio](http://127.0.0.1:4176/prototypes/market-operations/). In the attention feed, choose Explain on Germany, or ask “Why did Germany’s revenue dip in March 2026?”.
2. When the answer settles, choose source 2. The view moves to Germany, March 2026, all products, and the URL records it. The record shows $1,211,930 actual, $1,314,025 forecast, −$102,095 against plan, $1,757,641 prior year, 5,524 units and −$452,949 (−27.2%) against February’s $1,664,879.
3. The chart selects March, the map zooms to Europe with Germany outlined, and the bridge shows all five products declined. Source 3 opens Veltrix: $427,196 in March, −$138,898 on February. The records show where revenue fell, not why.
4. The citation and its record row turn lime. Back to Portfolio restores the previous filters. Switching modes keeps the market, month, product and window.

### Data and trust

`data.json` holds 1,560 market–product–month records: 13 markets, five products and 24 months from June 2024 to May 2026. Sum dollar amounts before calculating ratios. Use `kpis.status` and `kpis.sharePct` only in the May 2026 all-products snapshot. `sharePct` is market share, so it is labelled “Mkt share”.

| Measure              | Definition                                                       |
| -------------------- | ---------------------------------------------------------------- |
| Revenue              | Sum of actual amounts in scope                                   |
| Gap to forecast      | Sum of actuals minus sum of forecasts                            |
| Attainment           | 100 × total actual / total forecast                              |
| YoY growth           | 100 × (total actual / total prior year − 1)                      |
| Monthly change       | Actual for this month minus actual for the previous month        |
| Product contribution | One product’s monthly change with the market scope held constant |

The May portfolio reached $22,850,419 against $22,748,448 forecast, +$101,971 or 100.4%, on 103,868 units. Germany and Spain are off track. The UK, France, Italy and Brazil are at risk. A status flag is independent of that month’s variance sign. The first month has no previous-month comparison. Never backfill it with zero.

| State             | How to see it                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| Normal            | Ask “Compare APAC and Europe” and open a region citation                                                            |
| Interrupted       | Ask for a summary and press Stop while words arrive. The partial text stays, without sources, and Retry is offered. |
| Low confidence    | Ask “Why are we under forecast?”. The label says so and Retry stays available.                                      |
| Abstain           | Ask “Will sales grow next year?”. The answer names the covered period and projects nothing.                         |
| Long              | Ask for a summary. After two paragraphs the answer collapses behind “Show the full answer”.                         |
| Failure           | Type “force error”. The question stays and Retry is offered. The fixture is deterministic, so it fails again.       |
| Invalid source    | “Source n unavailable” appears as text and the view stays put                                                       |
| No search match   | “No market matches” the query, with the filters still visible                                                       |
| Failed alert save | Add `&fail=1` or tick Simulate a failed save. The rule rolls back and Retry keeps the draft.                        |

Answers replay the starter fixtures in the browser, in the same event shape as the mock `POST /api/chat`. The fixtures carry no citation offsets, so each citation attaches to the first sentence that names its product, month or place. When a canned answer disagrees with the records, the computed check says so. Alerts live in memory only. No notifications are sent.

## Accessibility

- Every chart has a table or list alternative and a text summary. Chart columns, heatmap cells and the radar selects are keyboard reachable.
- Status always pairs color with a word and a Reicon shape. Gains and losses carry signs.
- Icon-only controls have accessible names and delayed tooltips. Toggle buttons expose `aria-pressed`, current navigation `aria-current`, sorted columns `aria-sort`.
- The floating panel is a dialog. While it or the phone drawer is open, the content behind is `inert`.
- View changes and answer progress are announced through `role=status` regions. Alert failures use `role=alert`.

## Fluid Functionalism and shadcn

The prototype restyles shared controls under `.desk`. The app uses [shared primitives](../../../../components/ui/) and a [Desk command menu](../../../../components/desk/command-menu.tsx). The controls include `Toggle` for segmented controls with a gliding highlight, `GlideList` for list hover and selection, `IconSwap` for chart and table switches, `Kbd` for shortcuts, `Tooltips` for delayed labels and `Thinking` for answer status. [NativeSelect](../../../../components/ui/native-select.tsx) is a native select with an icon and a visible value. When moving into the app, install the matching components from the `@fluid` registry in `components.json` and map the shadcn variables onto `--dk-*`: background to canvas, card and popover to surface, primary to action, muted to surface-2, border to line, ring to ink, radius to control.

## Fonts and brand

| Asset     | Source and license                                                                                                                          | Use                                         |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Geist     | [Fontsource Geist](https://fontsource.org/fonts/geist) · SIL OFL 1.1                                                                        | Title and figures                           |
| Inter     | [Fontsource Inter](https://fontsource.org/fonts/inter) · SIL OFL 1.1                                                                        | Interface and data                          |
| Reicon    | [Icon library](https://reicon.dev/icons) · [MIT](https://github.com/dqev/reicon/blob/main/LICENSE)                                          | All icons, through `components/ui/icons.ts` |
| Geography | [Natural Earth admin-0 countries](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-countries/) · public domain | Country outlines for the map                |

Use Reicon Outline at its default 1.5 stroke. The temporary product mark is a graphite tile with rising bars, the last one lime. Chart marks and country fills encode data.

## Provenance and caveats

Desk is a new design informed by the supplied brief and reviewed on 16 December 2026. Its tokens are independent of the reference brands.

- [Kravio](https://dribbble.com/shots/26498596) informed the shell proportions, the gray frame with a white inset, compact metric cards and the right-hand activity panel.
- Midday, Attio, Mercury, Hex, Cube, Plausible, Bklit and Felt informed restraint, chart legibility and the in-context copilot.
- [Fluid Functionalism](https://www.fluidfunctionalism.com/) and [shadcn/ui](https://ui.shadcn.com/) set component behavior and the registry the app installs from.
- [Unslop by Damir Sokolovsky](https://github.com/heydamir/unslop) informed the review against generic patterns, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Nuova OS, Vocalyn, AI-BL and ORVIA were Pinterest pins that required sign-in, so they were not viewed. The prototype lives in `design/prototypes/market-operations` and does not replace the starter app.

## Token reference

The complete token block from `desk.css`. Each value is literal and ready to copy onto a `.desk` root.

```css
.desk {
  --dk-canvas: #f5f5f4;
  --dk-surface: #fff;
  --dk-surface-2: #f7f7f7;
  --dk-recessed: #f0f0ef;
  --dk-line: #e8e8e6;
  --dk-line-strong: #dadad7;
  --dk-ink: #151517;
  --dk-ink-2: #5e6065;
  --dk-muted: #6b6d72;
  --dk-action: #191a1d;
  --dk-graphite: #272729;
  --dk-selected: #edeeeb;
  --dk-lime: #d4fa64;
  --dk-lime-soft: #effbcf;
  --dk-lime-ink: #28340d;
  --dk-positive: #44745c;
  --dk-positive-bg: #eaf3ed;
  --dk-negative: #a94b40;
  --dk-negative-bg: #f9ece9;
  --dk-warning: #96631f;
  --dk-warning-bg: #faf1df;
  --dk-bar-top: #dcdcd8;
  --dk-bar-bottom: #ececea;
  --dk-land: #e4e4e1;
  --dk-hover: rgb(21 21 23 / 0.04);

  --dk-font: "Inter Variable", Inter, ui-sans-serif, system-ui, sans-serif;
  --dk-display: "Geist Variable", Geist, "Inter Variable", ui-sans-serif, system-ui, sans-serif;

  /* Concentric corners: frame 14, its inset 10, controls 8, chips 6. */
  --dk-r-frame: 14px;
  --dk-r-inset: 10px;
  --dk-r-control: 8px;
  --dk-r-small: 6px;
  --dk-h: 32px;
  --dk-h-compact: 28px;
  --dk-ring: 0 0 0 1px var(--dk-line);
  --dk-raised: 0 0 0 1px rgb(21 21 23 / 0.06), 0 1px 2px rgb(21 21 23 / 0.06);
  --dk-floating: 0 0 0 1px rgb(21 21 23 / 0.06), 0 16px 40px -12px rgb(21 21 23 / 0.28);

  --dk-ease: cubic-bezier(0.2, 0, 0, 1);
  --dk-fast: 120ms;
  --dk-shift: 200ms;
  --dk-panel: 260ms;
}
```
