# Market Operations

A monthly commercial review over the supplied dataset, with a copilot whose answers cite the sales records behind them. **Executive** shows KPIs, revenue against forecast, the dot map, products and a market watchlist. **Analyst** adds exact figures, a radar comparison and a forecast-gap heatmap. A copilot citation opens **evidence**: the record, the month on every chart and the product bridge. Each reporting selection lives in the URL, so a link reproduces it. Open [the failure demo](http://localhost:3000/?market=de&fail=1) to see a failed alert save roll back.

## Local development

Use Node.js 24+ and the pnpm version in `package.json`. No API keys or environment files are needed. Run `make` to list the available commands.

```sh
make install
make dev
```

Open [the portfolio](http://localhost:3000), [Germany in Analyst mode](http://localhost:3000/?mode=analyst&market=de&period=2026-03) or [the Germany March evidence](http://localhost:3000/?market=de&period=2026-03&evidence=true).

Without GNU Make, run `pnpm install --frozen-lockfile` and `pnpm dev`.

## Checks and production preview

Playwright starts Next.js on port 3100. Stop `make dev` before running the default browser suite. To keep the development server running, test the production build with `PLAYWRIGHT_PRODUCTION=1 make test-e2e` after a successful `make check`.

```sh
make check
make install-browser
make test-e2e
make start
```

`make check` runs `pnpm check` (ESLint, strict TypeScript and Vitest) followed by `pnpm build`. The browser suite runs separately. Install Chromium once and again after Playwright upgrades. For a production preview alone, run `make build` followed by `make start` on port 3000.

### Cognitive complexity

`make lint` runs the framework and architecture checks (`make lint-eslint`) followed by
`make lint-complexity`. SonarJS allows a cognitive complexity score of **10 per function**
across TypeScript and TSX, including the library and tests. Inline ESLint directives cannot
suppress this check. If a function exceeds the limit, simplify the branches or extract a
named decision or private component, then rerun the focused check and `make check`.

## Structure

- **Routing.** `app/page.tsx` and `components/desk/use-view.tsx` share the nuqs contract in `@desk/query`. One `ViewProvider` owns the URL selection and pending transition. Evidence history entries remember the original filters. Shared links open independently. `@domain/view` decides how it changes.
- **Data.** Only `@server/catalog` and `@server/metrics` read the dataset. The server Board builds the active layout with `@server/overview` and `@server/analysis`. Client frames receive plain values. Market share comes from the latest all-product snapshot. The radar reports each market’s share of portfolio revenue for the selected period and product.
- **Interactions.** `components/desk/` owns the shell, charts, overlays and cancellation. `components/ui/` holds reusable primitives. `domain/` owns market decisions, alert rules, turns and citation resolution.
- **Chat.** `src/api/chat.ts` defines the contract shared by the fixture route and the cancellable reader in `src/api/read-chat.ts`. Keep shared code out of the root `api/` directory so Vercel routes `POST /api/chat` to `app/api/chat/route.ts`.
- **Library.** `lib/` holds typed failures, synchronous results and cancellable work. The chat reducer tracks one active turn alongside history. Alert retries reuse the rule ID with a new attempt ID.
- **Design.** Tailwind v4 utilities on the Desk tokens in `app/globals.css`. See the [Desk design system](.claude/skills/market-ops/references/design-system.md). Charts are hand-drawn SVG, each with a table or list alternative.
- `POST /api/chat` streams fixtures following [the contract](CONTRACT.md). Zod validates the request and every event.

Try the stream with the development server running.

```sh
curl -N http://localhost:3000/api/chat -H 'Content-Type: application/json' -d '{"question":"What happened in Germany?"}'
```

## Decisions and trade-offs

**Follow a number.** Select Germany, ask the copilot what happened, then open the March 2026 source. The sales record shows $1,211,930 in revenue against a $1,314,025 forecast. Back restores the previous filters. A shared evidence link also works for someone who never saw the conversation.

**State and rendering.** The Next.js App Router lets the server aggregate the fixed dataset and render the selected board. A filter change costs a server round trip, but the browser can link directly to the same selection without downloading the entire series or maintaining a second data cache. The nuqs parsers give the server and client the same URL defaults. Drafts, conversation history and alert rules stay in memory and disappear on reload.

**Charts and controls.** Tailwind tokens keep the spacing, type and status colors consistent across native selects, Base UI scroll areas and custom controls. SVG gives the revenue bars, radar and map precise alignment with their labels. The cost of replacing ECharts is owning resizing, hit targets and keyboard behavior. Compare the same period in the revenue table for exact amounts. The radar uses revenue share within the selection. The latest all-product market share answers a different question.

**Trust and recovery.** A POST with a streamed response carries the question in the body and lets the reader cancel work. Zod checks each event. Each attempt has its own ID so late tokens cannot change a newer answer. The copilot displays plain text, distinguishes uncertainty and abstention, and resolves citations against the catalog. The separate evidence view reads the underlying sales data. React Hook Form handles edits while the alert schema validates the rule. The simulated save can roll back and retry without creating a second rule.

## Accessibility and testing

Keyboard users can jump to a section, step through months and dismiss overlays with Escape. Dialogs restore focus. Chart tables and lists expose exact values, status labels supplement color, and live regions announce changes. Reduced-motion styles limit transitions. WCAG 2.1 AA remains a target. A manual screen-reader pass, contrast audit, zoom checks and testing on physical touch devices are still needed.

Vitest exercises calculations, malformed streams, stale events, citation resolution and alert retries. Component tests exercise the panel and form. Playwright covers desktop and mobile Chromium, including history, pinned columns, focus and clipboard failure. The checks do not cover Safari, Firefox, a live model or durable alert storage.

## Production plan

[GitHub Actions](.github/workflows/check.yml) installs the frozen lockfile, runs `make check` and tests the production build in Chromium on each PR. The app needs a Next.js runtime for the dynamic board and streaming route. Serve hashed assets from the CDN, keep chat responses uncached and version any future aggregate cache by dataset and filters.

Before a wider rollout, establish a route bundle budget and measure field performance at the 75th percentile. Target LCP under 2.5 seconds, INP under 200 ms and CLS under 0.1. Profile long answers on a slower phone before changing token update frequency. Add client error reporting, route error boundaries and metrics for time to first token, interrupted streams and failed saves. Keep questions and response text out of telemetry. Gate promotion on a deployed smoke test and keep the previous deployment available for rollback. These are follow-up tasks.

## AI-assisted workflow

The [project skill](.claude/skills/market-ops/SKILL.md) records module ownership, interface rules and verification steps. Codex split the implementation into reviewable branches and ran the build and browser suite at each stage. A separate read-only review checked intermediate dependencies and test coverage. Use generated suggestions for candidate changes and edge cases. Check calculations against the supplied records, reproduce feedback before changing behavior and keep test expectations independent of generated answers.

## Starter materials

| File                      | What it is                                                                                                                                                                   |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data.json`               | The canonical market operations dataset: regions, markets (with ISO country codes and latest-period KPIs), products, and a 24-month series. Identical for every candidate.   |
| `fixtures.json`           | Canned question to answer pairs for the assistant, including a low-confidence answer, an abstain, an error, and a long response. Citations point at real ids in `data.json`. |
| `reference/chat-route.ts` | A ~40-line Next.js App Router handler that streams a fixture as Server-Sent Events.                                                                                          |
| `CONTRACT.md`             | The streaming event contract and the full shape of `data.json` and `fixtures.json`. Read this first.                                                                         |
