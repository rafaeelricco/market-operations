# Verify

Use the [Makefile](../../../../Makefile), [package scripts](../../../../package.json) and current test
configuration. Check the baseline in a changing checkout. Keep plans and reviews read-only.

## Complexity

`make lint-eslint` checks framework and import rules. `make lint-complexity` runs SonarJS separately
with inline configuration disabled. A score of 10 passes and 11 fails in application, library and test
functions. Follow [functions](functions.md#cognitive-complexity) to refactor a violation.
Both checks run in order through `make lint` and `make check`.

## Which check

| Change                                       | Check and expected result                                                                                                                           |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Iterating on one decision                    | Run the relevant test with `pnpm exec vitest run tests/view.test.ts` or use `make test-watch`. Replace the example path with the owning test.       |
| Module header or exports                     | Run the [header checker](documentation.md#check) and review the export list, directives and callers.                                                |
| Application code                             | Run `make check`. Lint, type checks, Vitest and the production build must pass. A client/server import error may appear only at build time.         |
| Route, navigation or cross-component journey | Also run `make test-e2e`. Exercise the actual user journey, including reload and Back for URL state.                                                |
| Visible change                               | Also collect [browser proof](#browser-proof).                                                                                                       |
| This skill                                   | Check the frontmatter, follow every reference, verify paths and heading anchors, then exercise representative tasks against current code and tests. |

`pnpm typecheck` generates route types before running TypeScript. If a combined check stops early, run the
independent checks that remain useful. [Playwright](../../../../playwright.config.ts) starts its own server
on port 3100. Use `make install-browser` if Chromium is missing. When a dev server is running, use
`PLAYWRIGHT_PRODUCTION=1 make test-e2e` after `make check` to exercise the current build.

## Tests

- [Vitest](../../../../vitest.config.ts) discovers tests under `tests/`. Test pure decisions with plain values
  and pass time, ids and dependencies explicitly. Exercise the effect separately with a controllable result.
  Test failure, cancellation, replacement and unmount where applicable.
- For the [route](../../../../tests/chat-route.test.ts), call `POST` with a real `Request` and read the body.
  For the [reader](../../../../tests/read-chat.test.ts), inject the POST adapter or a body split across chunks.
- For components, use Testing Library with `// @vitest-environment jsdom` first, `userEvent` and queries by
  role and accessible name. Use `NuqsTestingAdapter` with `searchParams` and `onUrlUpdate` for URL controls.
  Keep actual navigation and focus checks in Playwright.

## Regression cases

Pick the rows affected by the task. Check the [domain map](domain.md) for the relevant tests and owners.

| Input or action                                                                  | Expected outcome                                                                                          |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `?market=de&region=apac`, then select portfolio                                  | Germany wins initially. Both place keys clear on returning to portfolio.                                  |
| Select March 2026 inside a window ending in May                                  | The window stays fixed through reload. The KPI agrees with the March point. The header totals the window. |
| Ask again during a partial answer, then deliver a late token from the first run  | The first turn stays stopped with its text. Only the new turn can change.                                 |
| Resolve a Germany source for March without a product while a product is selected | Open Germany in March across all products. An unknown id leaves a readable source without a link.         |
| Submit a duplicate alert                                                         | The scope error appears and no save starts.                                                               |
| Simulate an unavailable save, then retry                                         | The optimistic row disappears, the draft survives and a successful retry saves one rule.                  |
| Overlap two attempts or settle a cancelled attempt late                          | Verify both reducer state and parent callbacks. Only the active success may append a rule.                |

## Browser proof

Use an available browser with the running app, or start the app with `make dev` when needed. Check 375px
and 1120px widths and any breakpoint affected by the change. Look for overflow, clipped figures, keyboard
focus, usable table alternatives, console errors and hydration warnings. For dialogs check Escape and restored
focus. For charts compare a selected figure with its text equivalent.

## Report

State what ran and the outcomes. For visual changes include the widths and states examined. Distinguish
observed failures from unverified cases and give the reason for any skipped check.
