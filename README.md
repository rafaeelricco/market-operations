# Market Operations

The initial view shows 24 months of revenue and forecast for the portfolio or one market. Select a market to share the view by URL, or expand **Monthly data** for the exact values.

## Local development

Use Node.js 24+ and the pnpm version in `package.json`. No API keys or environment files are needed. Run `make` to list the available commands.

```sh
make install
make dev
```

Open [the portfolio](http://localhost:3000) or [Germany](http://localhost:3000/?market=de).

Without GNU Make, run `pnpm install --frozen-lockfile` and `pnpm dev`.

## Checks and production preview

Stop `make dev` before running Playwright. It starts its own Next.js server on port 3100, and only one development server can run per checkout.

```sh
make check
make install-browser
make test-e2e
make start
```

`make check` runs `pnpm check` (ESLint, strict TypeScript and Vitest) followed by `pnpm build`. The browser suite runs separately. Install Chromium once and again after Playwright upgrades. For a production preview alone, run `make build` followed by `make start` on port 3000.

## Structure

- The App Router page reads the market from the URL. It aggregates the supplied monthly rows on the server and passes the chart only the selected totals. The headline uses the same rows as the table to avoid small rounding differences with the precomputed KPIs.
- The market selector uses shadcn/ui and nuqs. ECharts renders the trend as SVG. Tailwind theme tokens live in `app/globals.css`.
- `POST /api/chat` streams fixtures following [the contract](CONTRACT.md). Zod validates the request and final event. The assistant UI and alert form are still pending. React Hook Form and its Zod resolver are installed for the form.

Try the stream with the development server running.

```sh
curl -N http://localhost:3000/api/chat -H 'Content-Type: application/json' -d '{"question":"What happened in Germany?"}'
```

## Original starter pack

This pack contains the data and a fake backend for the Market Operations console assignment, so you can spend your time on the front-end rather than on plumbing.

### What's inside

| File | What it is |
| --- | --- |
| `data.json` | The canonical market operations dataset: regions, markets (with ISO country codes and latest-period KPIs), products, and a 24-month series. Identical for every candidate. |
| `fixtures.json` | Canned question to answer pairs for the assistant, including a low-confidence answer, an abstain, an error, and a long response. Citations point at real ids in `data.json`. |
| `reference/chat-route.ts` | A ~40-line Next.js App Router handler that streams a fixture as Server-Sent Events. |
| `CONTRACT.md` | The streaming event contract and the full shape of `data.json` and `fixtures.json`. Read this first. |

### Using it

1. Read `CONTRACT.md`.
2. Drop `reference/chat-route.ts` in at `app/api/chat/route.ts` and point its import at your copy of `fixtures.json` (or write your own endpoint that follows the same contract).
3. Load `data.json` for the dashboard and resolve citation ids against it.

You are free to use this as-is, extend it, or replace it with your own equivalent. Do not turn it into a real backend, and do not wire up an actual LLM; neither earns extra credit. The numbers are synthetic but internally consistent, with a deliberate story baked in (see the notes in `CONTRACT.md`).
