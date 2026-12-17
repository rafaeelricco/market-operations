# Market Operations

Market Operations helps you track sales across markets and products. Compare results with the forecast, ask Copilot what changed and check the sales records it cites.

[Open the live dashboard](https://market-operations.vercel.app/) · [Download the two-minute walkthrough](docs/walkthrough.mp4?raw=1) · [Run locally](#getting-started)

[![May portfolio showing $22.85M revenue, 100.4% attainment, three top movers and six markets needing attention](docs/screenshots/executive-overview.png)](https://market-operations.vercel.app/)

## Getting started

You’ll need Node.js 24 or newer and [pnpm 12.29.0](package.json). If you’re using a version manager, you can switch to Node.js 24 to match [CI](.github/workflows/check.yml).

The app comes with a mock backend, so you can run it without setting up API keys or an `.env` file.

```sh
make install
make dev
```

Once the server is running, open [localhost:3000](http://localhost:3000/) in your browser.

You can also run `make` to see all available commands. If you prefer to use pnpm directly, run `pnpm install --frozen-lockfile` and then `pnpm dev`.

## How it works

For this take-home, imagine you’re a commercial director reviewing the sales results for May 2026.

Sales were **$101,971** above forecast, but six markets still needed attention. Let’s take a closer look at Germany and see what happened there in March.

1. In **Attention**, choose **Explain** next to Germany. On mobile, open the chat bubble first. Copilot streams a prepared answer about March, then shows numbered sources.
2. [Source 2](https://market-operations.vercel.app/?market=de&period=2026-03&evidence=true) shows March revenue of **$1,211,930**, down **$452,949** from February and **$102,095** below forecast.
3. [Source 3](https://market-operations.vercel.app/?market=de&product=veltrix&period=2026-03&evidence=true) attributes **$138,898** of the drop to Veltrix. **Change by product** shows how much each product declined. The records can’t tell you why.
4. Go back and open [Analyst mode](https://market-operations.vercel.app/?mode=analyst&market=de&period=2026-03&compare=fr&compare2=gb). Select a heatmap cell or a revenue bar, then choose **Copy link to this view**.

[![Copilot source 3 beside the March Veltrix sales record for Germany, showing $427,196 actual and $461,648 forecast](docs/screenshots/copilot-evidence.png)](https://market-operations.vercel.app/?market=de&product=veltrix&period=2026-03&evidence=true)

More screenshots show [Analyst figures](docs/screenshots/analyst-dashboard.png), [the radar, map and heatmap](docs/screenshots/geographic-comparison.png), [alert configuration](docs/screenshots/alert-configuration.png) and [the phone layout](docs/screenshots/mobile-dashboard.png).

### Reading the numbers

The [dataset](data.json) covers 13 markets, four regions and five products from June 2024 through May 2026. The [server](server/metrics.ts) checks all 1,560 rows for gaps and duplicates, then calculates percentages from totals.

| Measure               | Calculation                                                |
| --------------------- | ---------------------------------------------------------- |
| Gap to forecast       | Actual minus forecast in USD                               |
| Attainment            | Actual divided by forecast, expressed as a percentage      |
| Year-over-year growth | Percentage change from the supplied prior-year sales value |
| Heatmap               | Attainment minus 100%, in percentage points                |

**Needs attention** changes with your selection. The **Attention** panel and alert previews always use May 2026 across all products.

Spain beat its forecast, but the dataset still flags it as off track.

Market share comes from the dataset’s May 2026 snapshot across all products. Germany’s 8.9% is its share of its own market, not of portfolio revenue.

Everyone sees the same number format and currency, wherever they open the dashboard. Copilot’s prepared answers quote figures as text, so a shared link, a sales record and an answer have to read the same in every market. The [formatters](domain/format.ts) share one locale and one currency, and the [server](server/catalog.ts) checks that currency against the dataset.

## Design decisions

With so much information to display, I was worried the dashboard would feel overwhelming.

So I started with the questions I thought people would ask.

- How is the business performing?
- Are we meeting our targets?
- What needs my attention today?
- Which markets are underperforming, and by how much?
- What explains those changes?
- How can I verify the explanation?

I organized the information in layers. Start with an overview, then explore a market or product that catches your attention.

**Executive** helps you decide where to focus. You can see monthly totals, what changed since last year and which products drove the change. The chart compares sales with forecast and last year over 6, 12 or 24 months.

**Analyst** lets you dig deeper into the same data with exact figures, a monthly heatmap and a radar chart.

Compare two or three markets on the radar. It ranks them across all 13 markets on revenue, growth, attainment, units and market share, with first place at the edge. Market share only exists for May 2026 across all products, so the radar drops that axis for other months and product filters and says why.

### Copilot

I wanted Copilot to help people investigate problems and make decisions with confidence.

That means showing where an answer comes from, how reliable it is and when the data can’t answer the question.

The dashboard uses sales records, while [Copilot](components/desk/copilot/) streams [prepared answers](fixtures.json). Every reply is tagged **AI-generated**. The records it cites open as **Source data**.

The starter’s answers didn’t match its own dataset. It named Germany, Italy and Brazil as the three markets at risk. The data flags the United Kingdom, France, Italy and Brazil as at risk, and Germany and Spain as off track. It also described a forecast shortfall, while May finished above plan. I rewrote the answers with figures calculated from `data.json`, and a [test](tests/fixture-accuracy.test.ts) checks them against the records.

The [mock route](app/api/chat/route.ts) receives your question and the view you asked from. Say “here” or “this month” and it names the market and month on your dashboard. Each question shows where it was asked from, so the reply still makes sense after you move on. Chat history doesn’t affect the reply.

| Try asking                          | What happens                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------------- |
| “Give me a portfolio summary”       | Stop midway, keep the partial reply and retry.                                     |
| “What’s behind the forecast miss?”  | Low confidence. Some markets missed forecast, but May finished above plan overall. |
| “How will Germany perform in 2027?” | Copilot explains that the data ends in May 2026.                                   |
| “Why did revenue dip here?”         | From Germany, the cited March answer. From France, a reply without citations.      |
| “force error”                       | Simulates a timeout on every attempt.                                              |

The mock checks your wording and whether the sources cover your question. It accepts common rewordings, such as “What markets are at risk?” or “APAC vs Europe”. Unrecognized phrases and invalid dates get a low-confidence reply without citations.

Even with a match, check that the sources answer what you meant.

## Technical decisions

### Architecture

I went with [Next.js](app/page.tsx) and TypeScript, as suggested in the assignment. I didn’t compare frameworks. I saw no clear reason to go a different way.

I wanted to keep most of the data processing on the server and use React in the browser to handle the interactions.

```mermaid
flowchart LR
    subgraph Server
        Data[data.json] --> Sales[Sales calculations]
        Fixtures[fixtures.json] --> API[Chat API]
    end

    subgraph Browser
        Dashboard[Dashboard]
        Copilot[AI Copilot]
    end

    Sales -->|Metrics and charts| Dashboard
    API -->|Streamed answers| Copilot
    Copilot -->|Open citation| Dashboard
```

For example, when you select Germany, the server calculates the numbers for that market and [renders the corresponding charts](components/desk/board.tsx). The browser handles things like tooltips, keyboard navigation and filter changes.

This means we make another request when switching markets, but we avoid sending the entire dataset and the ECharts runtime to the browser.

The Copilot works independently through a streaming API. When you open a citation, the dashboard takes you to the corresponding sales record.

### State management

I wanted people to share the view they were looking at, so I kept the selection in the URL using [nuqs](components/desk/query.ts).

| State                                     | Where it lives   |
| ----------------------------------------- | ---------------- |
| Sales data and calculations               | Server           |
| Selected market, product, period and mode | URL              |
| Chart comparisons and table filters       | URL              |
| Conversations and saved alerts            | React state      |
| Tooltips, dialogs and focus               | React components |

[ViewProvider](components/desk/use-view.tsx) coordinates URL changes. [Desk](components/desk/desk.tsx) keeps conversations and saved alerts across views until you reload.

Switching markets, products or modes, or opening and closing a sales record, adds a history entry. Changing only the month or comparison updates the current entry. **Back** returns you to your previous view. Sorting a [watchlist](https://market-operations.vercel.app/?mode=analyst&show=watchlist&search=Germany&sort=gap.asc) leaves totals unchanged.

### Components and styling

I set the visual direction from two references, [Fluid Functionalism](https://www.fluidfunctionalism.com/) and [shadcn/ui](https://ui.shadcn.com/), with Geist and Inter for type.

I used Base UI for scrolling and shared Tailwind [tokens](app/globals.css) to keep charts and [controls](components/ui/) consistent. I kept the styles in Tailwind instead of importing a prototype’s stylesheet.

[Navigation](components/desk/navigation.tsx) handles the sidebar and header. I grouped the [dashboard components](components/desk/) by feature.

### Organizing the code

Almost everything outside React was ending up in `lib/`. I’ve seen how hard that gets to maintain. So I asked the AI to look at one of my projects and apply the same principles here.

I kept [reusable code](lib/), [data access](server/), [business rules](domain/) and [UI components](components/desk/) separate.

I use pure functions where I can. For example, I can test a failed alert save without rendering the form.

### Charts

I started with Apache ECharts, then tried custom SVGs to control how bars and labels lined up. I wasn’t sure I wanted to maintain every chart myself, so I gave ECharts another try.

I ended up using [ECharts](components/desk/echarts.tsx) to render SVG on the server and React for resizing, tooltips and keyboard navigation.

This keeps ECharts out of the browser bundle but adds work on the server and makes responses larger.

I checked the migration with visual comparisons and keyboard tests.

The [revenue](components/desk/revenue/) and [radar](components/desk/radar/) charts use the same calculations to draw the charts and position their [controls](components/desk/revenue/revenue-frame.tsx).

On the [map](components/desk/map/map-chart.tsx), I reused the Natural Earth paths for keyboard selection.

### Streaming

I used `fetch` so I could POST a question and let users stop a reply midstream.

A server-sent event can arrive in chunks, so the [reader](src/api/read-chat.ts) waits for the full event before Zod checks it against the [contract](CONTRACT.md).

The first reader handled the stream by hand. I asked why it wasn’t using the `Future` and `Stream` abstractions from my own projects, and moved it onto them.

The [reader](src/api/read-chat.ts) returns a [Stream](lib/stream.ts) of validated events. I wanted to keep two outcomes distinct. A server can send a valid `error` event, or the connection can drop before an answer arrives. The first goes through `forEach` like any other event. The second rejects the [Future](lib/future.ts) that `forEach` returns, with a typed reason.

[Copilot](components/desk/copilot/use-copilot.ts) starts the request with `fork` and keeps its cancel function. Stop aborts the request and preserves the partial answer. The [reducer](domain/chat.ts) ignores late events from previous requests and marks a reply as cut off if the body closes before a final event.

React renders answers as plain text. [Citations](domain/citations.ts) only become clickable when they match a sales record.

```sh
curl -N http://localhost:3000/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"question":"What happened in Germany?"}'
```

### Alerts

I used React Hook Form for [alerts](components/desk/alerts/) and Zod for validation. I have my own schema library, but for this project I kept Zod. Fluture lets me cancel saves and streams the same way.

When you save an alert, it appears in the list right away. If the save fails, the row disappears but you keep your draft.

Try opening [Germany](https://market-operations.vercel.app/?market=de&fail=1) and saving the default rule under **Set alert**. After the simulated failure, retry the original rule or edit it first. The demo sends no notifications.

I noticed Germany’s May summary listed 92.0% attainment. Dividing sales by forecast ($1,676,586 ÷ $1,817,644) gives 92.24%.

I used the calculated value for charts and alerts. It’s below the default 95% threshold.

## Accessibility

Press **Tab** once for **Skip to dashboard** or twice for **Skip to Copilot**, then **Enter**. The first shortcut focuses the current heading without changing the filters or leaving a sales record. The second opens the question field and keeps your draft.

Use the arrow keys to explore months, countries, heatmap cells and comparison ranks. **Enter** selects a country. You can move the pointer onto a preview to read it. **Escape** dismisses the preview without changing the selection. If a tooltip is open in a floating panel, press **Escape** again to close the panel.

Tables, signed values and labels give you the numbers without relying on color. Each sparkline has a summary and a description with every month and value.

Copilot announces the scope when a question starts, then the confidence and number of available sources when it finishes. It also reports when it can’t answer or you stop a reply. Streaming text stays out of the live region. Open a citation to focus the sales record. **Back** returns to the source when it’s still available.

### Accessibility checks

[Playwright and axe](tests/e2e/accessibility.spec.ts) check selected screens against WCAG 2.1 A and AA. The browser tests also cover [keyboard shortcuts](tests/e2e/skip-navigation.spec.ts), [forced colors](tests/e2e/focus.spec.ts), [radar focus](tests/e2e/comparison.spec.ts), reduced motion and expanded text spacing. The 640 × 512 and 320 × 256 CSS pixel viewports simulate the space available at 200% and 400% zoom on a 1280 × 1024 window.

These manual checks still need a screen reader and physical devices.

- **VoiceOver with Safari and NVDA with Firefox** — Read Germany’s March 2026 revenue trend. Check that March is $1,211,930. Ask Copilot about Germany, stop and retry, then open a source. Listen for one update per stage and check where focus lands.
- **Windows High Contrast** — Tab through the filters, search results, charts and alert form. Enter an invalid threshold and check that focus, selection and the error are distinguishable.
- **Phone with VoiceOver or TalkBack** — Open Copilot, follow a citation, return to the answer and try saving an alert with the keyboard open. Check that you can reach every control and hear any save error.

## Testing

```sh
make check
make install-browser
PLAYWRIGHT_PRODUCTION=1 make test-e2e
```

`make check` runs the linters, checks the types, runs Vitest and creates a production build.

Reinstall Chromium after Playwright upgrades. The tests use port 3100. Stop `make dev` before running `make test-e2e` in development mode.

CI runs the browser suite in Chromium. After `make check`, use all three engines to catch differences in keyboard focus and scrolling at high zoom.

```sh
pnpm exec playwright install chromium firefox webkit
PLAYWRIGHT_PRODUCTION=1 pnpm exec playwright test board-focus.spec.ts skip-navigation.spec.ts accessibility.spec.ts --browser=all
```

### What I tested

I focused on mistakes that could change the numbers or stop someone from finishing a task.

I used [Vitest](tests/) for calculations, components, streaming and failed saves. [Integration tests](tests/chat-route.test.ts) send questions to the endpoint and check the events it returns.

With [Playwright](tests/e2e/), I tested sharing, keyboard navigation and recovery from failures on desktop and mobile layouts.

I can test chart values and whether a tooltip opens. But I still use the app myself to check alignment, see which numbers stand out and judge how the interactions feel.

### What I skipped

Since Copilot uses prepared answers, I tested the assignment questions, common rewordings and known date issues. I skipped testing every possible phrasing.

At one point I cut the test suite roughly in half and kept the tests for what matters most. I’d add more integration tests as the app grows.

## Engineering standards

### What I followed

- Strict TypeScript, with no `any` and no casts.
- Pure functions and small state machines for decisions, with effects at the edges.
- A cognitive complexity limit of 10 per function. A function that goes over gets refactored.
- [Import restrictions](eslint.config.mjs) between `lib/`, `domain/`, `server/` and the components.
- `lib/` only holds abstractions I’d reuse in another project.
- Every change goes through a pull request, and [CI](.github/workflows/check.yml) has to pass before I merge.

### What I skipped

In personal projects, I also check dependency graphs for circular imports. That felt excessive for a fixed dataset and mock backend.

I deferred the stretch goals until both surfaces worked. Then I added the command palette and a Copilot that knows the current view. I skipped live mode and Storybook. The largest table has 13 rows, so I didn’t virtualize it.

## Production

### Performance

I measured a local production build. Each result is the median of three cold runs per device profile.

| Local measurement          | Desktop | Emulated phone |     Budget |
| -------------------------- | ------: | -------------: | ---------: |
| Largest Contentful Paint   |   96 ms |         476 ms | ≤ 2,500 ms |
| Interaction to Next Paint  |   56 ms |          88 ms |   ≤ 200 ms |
| Cumulative Layout Shift    |   0.000 |          0.006 |      ≤ 0.1 |
| Initial encoded JavaScript |  319 KB |         319 KB |   ≤ 350 KB |

I ran Chromium at 1440 × 900 and 375 × 812. On mobile, I used a 4× CPU slowdown, 100 ms latency and a 3.2 Mbps connection.

Each time, I asked for a portfolio summary, opened the first cited sales record, went back and switched to Analyst.

No task exceeded 50 ms during streaming. Before the charts moved to ECharts, Firefox flagged slow scrolling in Analyst. I haven’t re-tested that.

Measuring this found a layout shift of 0.205 on about one in three cold desktop loads. The board painted before the side panel arrived, then narrowed. The board now reserves the panel’s width, and the shift is gone in 12 cold loads.

If you scroll up during a reply, auto-scroll stops so you can keep reading.

### Deployment

[GitHub Actions](.github/workflows/check.yml) runs the checks described above on every pull request. Vercel creates preview deployments and deploys changes from `main`.

The dashboard and chat need a Next.js runtime. I’d cache hashed assets on the CDN and keep `no-cache, no-transform` on chat responses so replies arrive incrementally.

### Error handling and monitoring

I added [page](app/error.tsx) and [root](app/global-error.tsx) error boundaries so users can retry when something goes wrong.

[Telemetry](components/web-vitals.tsx) sends Web Vitals and rendering errors to a [small route](app/api/telemetry/route.ts). The route checks each signal against a [schema](src/api/telemetry-contract.ts) and writes one JSON line to the server log. On Vercel, that’s the runtime log.

A rendering error carries the boundary name and the Next.js error digest. Errors thrown in the browser have no digest.

In production, I’d send these to a monitoring service and track Web Vitals at the 75th percentile by device, rendering errors, time to first token and failed saves.

I’d keep URLs, questions, answers and raw exceptions out of those reports.

## How I used AI

I used Claude and Codex. Most of my tokens went into testing. While the agents worked, I read the code, used the app and took notes.

Several prototypes met the requirements, but I wasn’t happy with how they looked or felt to use.

So I brought in visual references and guided the next iterations. I think this is where human judgment makes a big difference.

I updated the [agent instructions](.claude/skills/market-ops/SKILL.md) as I made decisions about the architecture.

For fixes, I described what happened, what I expected, which files to change and how to verify the result.

What I do:

- Ask for a plan before any code. I want to see what the agent will do first.
- Split the work into small pull requests and merge only when CI is green.
- Run agents in parallel on separate files, and verify each batch before starting the next.
- Ask for before-and-after screenshots when a refactor shouldn’t change how things look.
- Ask a second session to check what the first one says it fixed.

What I don’t:

- Merge code that ignores the project’s patterns, even when it works.
- Accept a partial migration. When an agent proposed moving only the radar to ECharts, I asked for all the charts.
- Trust tests to judge the design. Taste is the part a test doesn’t catch.

Codex split the work into pull requests. A separate review caught a date we were reading as January. The [regression test](tests/chat-route.test.ts) checks that `06/01/2026` means June 1, outside the dataset.

## What I’d do with more time

I’d start by watching real users. I based the design on the requirements, visual references and my own judgment. I’d like to see how well it works in practice.

Can people spot an underperforming market, investigate it, check Copilot’s answer and decide what to do next? After switching months, can they tell which figures belong to the answer?

I’d also try larger datasets, missing records, slower responses and less predictable AI answers.

Before a pilot, I’d replace the mock backend, save alerts across sessions and track notification delivery.
