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

Germany’s market share (8.9%) and its share of portfolio revenue (7.3%) measure different things.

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

Compare two or three markets on the radar. It ranks them across all 13 markets, with first place at the edge. Revenue and portfolio share rank alike because both use the same sales figures.

### Copilot

I wanted Copilot to help people investigate problems and make decisions with confidence.

That means showing where an answer comes from, how reliable it is and when the data can’t answer the question.

The dashboard uses sales records, while [Copilot](components/desk/copilot/) streams [prepared answers](fixtures.json).

Like the [starter handler](reference/chat-route.ts), the [mock route](app/api/chat/route.ts) only receives your question. Filters and chat history don’t affect the reply.

| Try asking                          | What happens                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------------- |
| “Give me a portfolio summary”       | Stop midway, keep the partial reply and retry.                                     |
| “What’s behind the forecast miss?”  | Low confidence. Some markets missed forecast, but May finished above plan overall. |
| “How will Germany perform in 2027?” | Copilot explains that the data ends in May 2026.                                   |
| “force error”                       | Simulates a timeout on every attempt.                                              |

The mock checks your wording and whether the sources cover your question. Unrecognized phrases and invalid dates get a low-confidence reply without citations.

Even with a match, check that the sources answer what you meant.

## Technical decisions

### Architecture

I went with [Next.js](app/page.tsx) and TypeScript, as suggested in the assignment.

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

I used Base UI for scrolling and shared Tailwind [tokens](app/globals.css) to keep charts and [controls](components/ui/) consistent.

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

The [reader](src/api/read-chat.ts) returns a [Stream](lib/stream.ts) of validated events. I wanted to keep two outcomes distinct. A server can send a valid `error` event, or the connection can drop before an answer arrives. The first goes through `forEach` like any other event. The second rejects the [Future](lib/future.ts) that `forEach` returns, with a typed reason.

[Copilot](components/desk/copilot/use-copilot.ts) starts the request with `fork` and keeps its cancel function. Stop aborts the request and preserves the partial answer. The [reducer](domain/chat.ts) ignores late events from previous requests and marks a reply as cut off if the body closes before a final event.

React renders answers as plain text. [Citations](domain/citations.ts) only become clickable when they match a sales record.

```sh
curl -N http://localhost:3000/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"question":"What happened in Germany?"}'
```

### Alerts

I used React Hook Form for [alerts](components/desk/alerts/) and Zod for validation. Fluture lets me cancel saves and streams the same way.

When you save an alert, it appears in the list right away. If the save fails, the row disappears but you keep your draft.

Try opening [Germany](https://market-operations.vercel.app/?market=de&fail=1) and saving the default rule under **Set alert**. After the simulated failure, retry the original rule or edit it first. The demo sends no notifications.

I noticed Germany’s May summary listed 92.0% attainment. Dividing sales by forecast ($1,676,586 ÷ $1,817,644) gives 92.24%.

I used the calculated value for charts and alerts. It’s below the default 95% threshold.

## Accessibility

I wanted people to explore the dashboard with a keyboard.

Use the arrow keys to move through months, heatmap cells and countries. Enter selects a country. Escape closes overlays and returns focus to the previous control.

When you open a citation, focus moves to the record once it loads.

Tables, labels and signed values let you read the numbers without relying on color or charts.

The app respects reduced motion preferences and announces chat and save updates through ARIA live regions.

I used [axe](tests/e2e/accessibility.spec.ts) to check selected screens against WCAG 2.1 A and AA and tested [radar focus in high contrast](tests/e2e/comparison.spec.ts).

I’d still like to test the application with screen readers and physical devices.

## Testing

```sh
make check
make install-browser
PLAYWRIGHT_PRODUCTION=1 make test-e2e
```

`make check` runs the linters, checks the types, runs Vitest and creates a production build.

Reinstall Chromium after Playwright upgrades. The tests use port 3100. Stop `make dev` before running `make test-e2e` in development mode.

### What I tested

I focused on mistakes that could change the numbers or stop someone from finishing a task.

I used [Vitest](tests/) for calculations, components, streaming and failed saves. [Integration tests](tests/chat-route.test.ts) send questions to the endpoint and check the events it returns.

With [Playwright](tests/e2e/), I tested sharing, keyboard navigation and recovery from failures on desktop and mobile layouts.

I can test chart values and whether a tooltip opens. But I still use the app myself to check alignment, see which numbers stand out and judge how the interactions feel.

### What I skipped

Since Copilot uses prepared answers, I tested the assignment questions and known date issues. I skipped testing every possible phrasing.

I kept strict TypeScript, import restrictions and a cognitive complexity limit of 10 per function.

In personal projects, I also check dependency graphs for circular imports. That felt excessive for a fixed dataset and mock backend. I’d revisit those checks and add integration tests as the app grows.

## Production

### Performance

I measured a local production build **before the ECharts migration**. Each result is the median of three cold runs per device profile.

| Local measurement          | Desktop | Emulated phone |     Budget |
| -------------------------- | ------: | -------------: | ---------: |
| Largest Contentful Paint   |   56 ms |         464 ms | ≤ 2,500 ms |
| Interaction to Next Paint  |   40 ms |          56 ms |   ≤ 200 ms |
| Cumulative Layout Shift    |   0.000 |          0.006 |      ≤ 0.1 |
| Initial encoded JavaScript |  323 KB |         323 KB |   ≤ 350 KB |

I ran Chromium at 1440 × 900 and 375 × 812. On mobile, I used a 4× CPU slowdown, 100 ms latency and a 3.2 Mbps connection.

Each time, I asked for a portfolio summary, opened Veltrix’s sales record, went back and switched to Analyst.

No task exceeded 50 ms during streaming. Firefox separately flagged slow scrolling in Analyst.

If you scroll up during a reply, auto-scroll stops so you can keep reading.

### Deployment

[GitHub Actions](.github/workflows/check.yml) runs the checks described above on every pull request. Vercel creates preview deployments and deploys changes from `main`.

The dashboard and chat need a Next.js runtime. I’d cache hashed assets on the CDN and keep `no-cache, no-transform` on chat responses so replies arrive incrementally.

### Error handling and monitoring

I added [page](app/error.tsx) and [root](app/global-error.tsx) error boundaries so users can retry when something goes wrong.

[Telemetry](components/web-vitals.tsx) stays in the browser.

In production, I’d track Web Vitals at the 75th percentile by device, rendering errors, time to first token and failed saves.

I’d keep URLs, questions, answers and raw exceptions out of those reports.

## How I used AI

I used Claude and Codex. Most of my tokens went into testing. While the agents worked, I read the code, used the app and took notes.

Several prototypes met the requirements, but I wasn’t happy with how they looked or felt to use.

So I brought in visual references and guided the next iterations. I think this is where human judgment makes a big difference.

I updated the [agent instructions](.claude/skills/market-ops/SKILL.md) as I made decisions about the architecture.

For fixes, I described what happened, what I expected, which files to change and how to verify the result.

Codex split the work into pull requests. A separate review caught a date we were reading as January. The [regression test](tests/chat-route.test.ts) checks that `06/01/2026` means June 1, outside the dataset.

## What I’d do with more time

I’d start by watching real users. I based the design on the requirements, visual references and my own judgment. I’d like to see how well it works in practice.

Can people spot an underperforming market, investigate it, check Copilot’s answer and decide what to do next? After switching months, can they tell which figures belong to the answer?

I’d also try larger datasets, missing records, slower responses and less predictable AI answers.

Before a pilot, I’d replace the mock backend, save alerts across sessions and track notification delivery.
