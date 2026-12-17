# Market Operations

[Open the live dashboard](https://market-operations.vercel.app/) · [Download the two-minute walkthrough](docs/walkthrough.mp4?raw=1) · [Run locally](#run-locally)

In May 2026, sales beat forecast by **$101,971**, yet six markets needed attention. Market Operations lets a commercial director spot an exception, ask Copilot about it and check the answer against the sales records. An analyst can open the same view to compare markets, months and products.

[![May portfolio showing $22.85M revenue, 100.4% attainment, three top movers and six markets needing attention](docs/screenshots/executive-overview.png)](https://market-operations.vercel.app/)

## Follow Germany’s March decline

1. In **Attention**, choose **Explain** on Germany. Copilot streams a prepared answer. The numbered links appear when the answer finishes. On a phone, use the chat bubble in the top bar to open the panel or reopen it after viewing a source.
2. Open [source 2](https://market-operations.vercel.app/?market=de&period=2026-03&evidence=true). March revenue was **$1,211,930**, down **$452,949** from February and **$102,095** below the March forecast.
3. Open [source 3](https://market-operations.vercel.app/?market=de&product=veltrix&period=2026-03&evidence=true). Veltrix contributed **$138,898** of the decline. Scroll to **Change by product** to see all five contributions. The records show how much sales changed. They cannot establish why.
4. Return to the dashboard and try [Analyst mode](https://market-operations.vercel.app/?mode=analyst&market=de&period=2026-03&compare=fr&compare2=gb). Select a heatmap cell or a revenue bar, then use **Copy link to this view** to share the selection.

[![Copilot source 3 beside the March Veltrix sales record for Germany, showing $427,196 actual and $461,648 forecast](docs/screenshots/copilot-evidence.png)](https://market-operations.vercel.app/?market=de&product=veltrix&period=2026-03&evidence=true)

More screenshots show [Analyst figures](docs/screenshots/analyst-dashboard.png), [the radar, map and heatmap](docs/screenshots/geographic-comparison.png), [alert configuration](docs/screenshots/alert-configuration.png) and [the phone layout](docs/screenshots/mobile-dashboard.png).

## Run locally

Use Node.js 24 or newer and pnpm 12.29.0, pinned in [package.json](package.json). The data and mock backend ship with the app. No API keys or environment files are required.

```sh
make install
make dev
```

Open [localhost:3000](http://localhost:3000/). Without Make, run `pnpm install --frozen-lockfile` and `pnpm dev`. Run `make` to list the available commands.

## How a selection reaches the screen

```mermaid
flowchart TD
  URL[Reporting URL] --> Page[Next.js page]
  Sales[data.json] --> Models[Server reporting models]
  Page --> Models
  Models --> Board[Executive, Analyst or evidence view]
  Board -->|Change selection| URL
  Board -->|Preview a rule| Alerts[Session alerts]
  Board -->|Ask a question| Chat[Copilot]
  Chat -->|POST| Route[Chat route]
  Fixtures[fixtures.json] --> Route
  Route -->|Stream events| Chat
  Chat -->|Open a citation| URL
```

The [App Router page](app/page.tsx) parses the URL and the [Board](components/desk/board.tsx) builds only the active layout. The server keeps an index of the fixed series. A reporting change costs a server round trip, but the browser receives the values it needs without downloading the whole series or keeping a second data cache.

[ViewProvider](components/desk/use-view.tsx) and the server share [nuqs parsers](components/desk/query.ts). A link opens the Executive portfolio for May 2026 by default.

| What changes                   | URL examples                                                                                                                                                                | Behavior                                                                           |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Place, product, mode or record | `region=eu`, `market=de`, `product=veltrix`, `mode=analyst`, `evidence=true`                                                                                                | Push a history entry. A valid market takes precedence over a region.               |
| Month, window, map or peers    | `period=2026-03`, `months=12`, `from=2025-06`, `metric=growth`, `compare=fr`, `compare2=gb`                                                                                 | Replace the entry. Selecting a month inside the window keeps that window in place. |
| Markets table                  | [Filtered watchlist](https://market-operations.vercel.app/?mode=analyst&show=watchlist&search=Germany&sort=gap.asc) with `show=watchlist`, `search=Germany`, `sort=gap.asc` | Replace the entry locally. Filtering and sorting leave the board totals unchanged. |

Use the evidence view’s **Back** button to restore the selection from before the first citation. It keeps the current mode, even after a same-tab reload. A recipient of an evidence link returns to that record’s own scope. Copy uses the current table inputs even when rapid typing has delayed address-bar updates. Chat history, drafts and saved rules stay in memory and disappear on reload.

## How to read the numbers

[The dataset](data.json) has 1,560 monthly rows covering 13 markets in four regions, five products and 24 months from June 2024 through May 2026. [The index](server/metrics.ts) checks identifiers, duplicates and coverage. It sums USD amounts and units before computing ratios.

| Measure               | Calculation                                                |
| --------------------- | ---------------------------------------------------------- |
| Gap to forecast       | Actual minus forecast in USD                               |
| Attainment            | Actual divided by forecast, expressed as a percentage      |
| Year-over-year growth | Percentage change from the supplied prior-year sales value |
| Heatmap               | Attainment minus 100%, in percentage points                |

- **Executive** shows the selected month and up to three movers by absolute year-over-year change. Selecting a market switches the movers to products. The revenue chart totals the visible 6, 12 or 24 months. Its bars, ticks and points show actual sales, forecast and prior-year sales. A separate strip shows each month’s gap.
- **Analyst** adds exact figures, a monthly heatmap and a radar comparing two or three markets. Ranks include all 13 markets. Ties share a rank, and first place sits at the edge. The table gives the actual values. The share axis expresses revenue as a fraction of portfolio sales, so the two rankings coincide.
- **Geography** shades countries by attainment or annual growth. Selecting one country keeps regional peers available. The map’s list gives exact figures, including for countries that are difficult to target on a phone.
- **Market status and share** come from the supplied May all-product snapshot. Spain is off track despite beating forecast. Germany’s 8.9% market share and its 7.3% share of portfolio revenue measure different things. Other months and product selections use unrounded attainment against plan and omit snapshot share.
- **Needs attention** follows the selected scope. In Germany in March, all five products missed plan. The **Attention** panel always tracks the six flagged markets in the May snapshot.
- **Evidence** shows the selected sales record. The product breakdown explains the change from the previous month across all five products. June 2024 has no previous month in the dataset.

## Copilot and failure handling

[The route](app/api/chat/route.ts) takes only the question. The first [fixture](fixtures.json) with a matching keyword wins, with a low-confidence fallback. Recognized dates outside the reporting window trigger an abstention unless the question requests a simulated error. Suggestions can reflect the current view, but dashboard filters and previous turns never reach the route. An in-range keyword match can still answer a different question. Check the stated scope and records.

| Try asking                          | What to look for                                                                          |
| ----------------------------------- | ----------------------------------------------------------------------------------------- |
| “Give me a portfolio summary”       | Stop the stream, keep the partial text and retry as a new turn.                           |
| “What’s behind the forecast miss?”  | Low confidence. May finished above plan overall despite shortfalls in individual markets. |
| “How will Germany perform in 2027?” | Copilot declines to project beyond May 2026.                                              |
| “force error”                       | The mock returns a failure. Retrying the same trigger reproduces it.                      |

```sh
curl -N http://localhost:3000/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"question":"What happened in Germany?"}'
```

Streaming `fetch` supports a POST body and cancellation. [The reader](src/api/read-chat.ts) buffers incomplete UTF-8 and Server-Sent Event frames. Zod checks the [wire format](CONTRACT.md) at runtime. [The reducer](domain/chat.ts) keeps one active turn, ignores stale events and preserves partial text on interruption. A completed answer renders as plain text with numbered links. [Citation resolution](domain/citations.ts) leaves unknown or conflicting references visible without a link.

### Try an alert failure

Open [Germany with a simulated failure](https://market-operations.vercel.app/?market=de&fail=1), choose **Set alert** and save the default rule. The preview checks May’s all-product data. The dashboard and alerts calculate Germany’s 92.2% attainment from $1,676,586 in sales divided by $1,817,644 in forecast, even though the supplied summary lists 92.0%. That falls below the 95% threshold.

React Hook Form manages edits and Zod checks the rule. A pending row appears during the 450 ms simulated save. On failure the row disappears, the draft survives and the simulation clears. Choose **Retry** to submit the original rule with a new attempt ID, or edit the draft and choose **Save alert**. Only one rule per scope, measure and direction can be active. This demo sends no notifications.

## Engineering decisions

- **Boundaries.** [Domain rules](domain/) take plain values. [Server modules](server/) read the dataset. [Desk components](components/desk/) own interaction, focus and cancellation. The shared [library](lib/) wraps typed results, failures and Fluture. A single cancellation convention covers both the stream and alert timer, at the cost of learning another abstraction.
- **Charts.** [Apache ECharts](components/desk/echarts.tsx) renders SVG on the server for revenue, radar, sparklines, the heatmap, geography, status and share bars, attainment and the product waterfall. This keeps the chart runtime out of the browser bundle. Server rendering costs CPU and adds SVG to HTML and reporting updates. Grouped bars share one plot per group, and each heatmap row shares one plot across its month cells.
- **Controls and styling.** React handles URL selections, focus, tooltips and responsive labels. Tailwind v4 maps [design tokens](app/globals.css) to [shared controls](components/ui/) and chart colors. A [custom ECharts series](components/desk/map/map-chart.tsx) uses the same Natural Earth paths as the keyboard targets. [Revenue](components/desk/revenue.tsx) keeps the forecast ticks and prior-year markers aligned with the bars. If a plot fails, its values remain available through tables, lists or text.
- **Accessibility.** Arrow keys move through months, heatmap cells and countries. Enter selects a country. Escape dismisses overlays and restores focus. A pending alert save keeps its dialog open until it settles. Opening a citation focuses the matching record when it arrives. Exact tables, text summaries, signed values and status labels supplement charts and color. Live regions announce turn states and save results. Reduced motion limits transitions.
- **Standards.** Strict TypeScript checks indexed access and optional properties. ESLint enforces import boundaries. SonarJS limits cognitive complexity to 10 per function, including tests. For this fixed dataset, the checks prioritize calculations, state transitions and real browser journeys over a coverage percentage or large snapshots of generated SVG.

## Verification

```sh
make check
make install-browser
PLAYWRIGHT_PRODUCTION=1 make test-e2e
```

`make check` runs both lint checks, generates route types, type-checks, runs Vitest and builds for production. Install Chromium once and after Playwright upgrades. The browser suite starts Next.js on port 3100. Stop `make dev` before using the default development-mode `make test-e2e`. For a production preview use `make start` after the build.

- **Vitest** checks that revenue adds up across the hierarchy in June 2024 (first month), March 2026 (Germany’s dip) and May 2026 (latest snapshot). It also checks prepared answers against the dataset, malformed stream frames, cancellation, stale events, citation resolution and alert rollback.
- **Playwright** covers Chromium desktop and phone layouts, history, copied links, chart navigation, focus and failure recovery. Automated axe checks target WCAG 2.1 A and AA rules on selected screens.
- **Deliberate limits.** The mock assistant tests cover the assignment questions, unsupported requests and known date regressions. They skip equivalent phrasings. Chart checks focus on values, keyboard access and readable alternatives. Exact pixel alignment across breakpoints is left to visual review.
- Additional local checks exercised navigation, scrolling and cited records in Chromium, Firefox and WebKit. Firefox reported a scroll performance warning during the Analyst journey. Manual screen-reader testing and physical device checks remain open.

## Performance and deployment

A long answer used to move upward as text and sources arrived. Replies now grow downward, follow the stream until the reader scrolls up or focuses an earlier answer, and preserve the reading position across tab changes.

| Local measurement          | Desktop | Emulated phone |     Budget |
| -------------------------- | ------: | -------------: | ---------: |
| Largest Contentful Paint   |   56 ms |         464 ms | ≤ 2,500 ms |
| Interaction to Next Paint  |   40 ms |          56 ms |   ≤ 200 ms |
| Cumulative Layout Shift    |   0.000 |          0.006 |      ≤ 0.1 |
| Initial encoded JavaScript |  323 KB |         323 KB |   ≤ 350 KB |

These medians come from three cold browser runs per profile on a local production build before the ECharts migration. Chromium ran at 1440 × 900 and 375 × 812. The phone profile used 4× CPU slowdown, 100 ms latency and 3.2 Mbps downstream. Each run streamed the summary, opened Germany’s Veltrix citation, returned and switched to Analyst. No tasks over 50 ms were observed during the summary stream. Field performance is still unknown.

[GitHub Actions](.github/workflows/check.yml) installs the frozen lockfile and runs the checks above on pull requests. Vercel creates previews and deploys `main`. The dynamic board and chat need a Next.js runtime. Serve hashed assets from the CDN and preserve the chat route’s `no-cache, no-transform` response and incremental delivery. After release, check the deployed commit, a shared record, streaming and Stop. If verification fails, restore the previous working production deployment and verify it before resuming releases.

[Page](app/error.tsx) and [root](app/global-error.tsx) fallbacks let the reader retry the current URL. [Local telemetry](components/web-vitals.tsx) emits `market-ops:telemetry` on `window` with a named Web Vital and finite value, or the failed boundary. No external collector receives events. For a wider rollout, forward only those fields, check the 75th percentile by device and measure time to first token, interruptions and failed saves. Keep URLs, questions, answers and exception details out of reports.

## AI-assisted workflow

The [project skill](.claude/skills/market-ops/SKILL.md) defines module ownership, naming, failure handling and verification. Codex split the work into pull requests. Separate read-only reviews checked assumptions against the implementation. One example was a review of the date guard. A test using `06/01/2026` reproduced a match for January when the intended US date was June 1, outside the data. The date guard now reads that US date as June 1 and the [regression test](tests/chat.test.ts) checks for an abstention.

A useful task template was to specify the observed behavior, expected result, files owned by the change and proof required. For the alert form, that meant showing the pending row on a short phone, forcing failure, editing the threshold and retrying. A browser test verifies that exactly one original rule survives.

## Personal reflections

I wanted to bring some of the patterns I've been using in my own projects to this take-home, especially pure functions, explicit state transitions and typed failures. One thing I asked the AI to change was how it organized the code. Almost everything outside React ended up in `lib/`. I've seen this happen in other projects, and after a while it's hard to tell what belongs there. So I asked it to keep only the reusable abstractions in `lib/` and separate the business rules, data access and UI. For example, I can test what happens when an alert save fails without rendering the form.

We started with ECharts and tried drawing the charts ourselves with SVG. The current version uses ECharts to generate the SVG and keeps the controls in React. As we worked on the design, I wanted more control over how the bars and labels lined up and how people could interact with the charts. The trade-off is that we're also responsible for things like resizing and keyboard navigation.

If I were building an MVP, I'd spend less time on the custom visualizations and more time going through the whole flow with users. Can they spot a market that's underperforming, ask the copilot what happened, check the numbers behind the answer and decide what to do next?

## Next steps

The next product test is whether a reviewer can tell which figures belong to the dashboard and which belong to a prepared answer, especially after changing the month. A production pilot would also need durable alert rules, delivery feedback and manual assistive technology checks. The current exercise keeps the original [dataset](data.json) and [reference handler](reference/chat-route.ts) alongside the [running mock](app/api/chat/route.ts).
