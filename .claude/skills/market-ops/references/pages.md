# Pages

Use the [domain modules](domain.md) for view transitions and financial decisions. Keep the page responsible for
composing the result. Read the installed Next.js guides for the APIs you touch ([stack](stack.md)).

## Where the read lives

1. [The server page](../../../../app/page.tsx) receives `PageProps<"/">` and awaits `searchParams`. Parse that
   plain object with `loadQuery` from `@desk/query`, then pass the query to `viewOf`. The separate `fail=1` flag controls
   [alert save failures](forms.md) and stays outside the view.
2. Pass the shell the plain `catalog`, `snapshotsAt(LATEST_PERIOD)` and `failSaves`. The latest all-products snapshots
   serve alerts and attention even when the board shows an earlier period.
3. Render [Board](../../../../components/desk/board.tsx) on the server as children of the interactive Desk shell.
   Evidence takes precedence over the executive or analyst layout. Each branch builds only the [models](data-views.md)
   it needs and passes plain values to its frames.

Keep `data.json` and runtime imports of `catalog`, `metrics`, `overview` and `analysis` on the server.
Use `import type` for their shapes in client code. Share [literal ids and periods](../../../../domain/ids.ts)
without importing the dataset. See the [serialization rules](lib.md#boundary) for library values.

## URL state

[Query](../../../../components/desk/query.ts) owns the shared query contract. [useView](../../../../components/desk/use-view.tsx)
reads the shared `ViewProvider`, which calls `useQueryStates` once. Keep one `NuqsAdapter` in [the layout](../../../../app/layout.tsx).

- Define each key once in `viewParsers`. Use `nuqs/server` for parser factories shared with a Server Component and for
  `loadQuery`, `serializeQuery` and `serializeFilters`. The root `nuqs` entry declares `"use client"`. Keep hooks there. Check the import in
  `components/desk/query.ts` itself. A server-safe loader in the page cannot fix a parser created from the client entry.
  Verify with a production build. Unit tests alone can miss this boundary.
- `viewOf` gives a valid market precedence over a region. With neither, it selects the portfolio. Convert select
  values with `placeOfValue` and `productOfValue` from [surface](../../../../components/desk/surface.ts).
- Send a single patch to `update`. It calls `changeView` and serializes the result with `queryOf`. Selecting
  `PORTFOLIO` clears both place keys. Opening [evidence](stream.md) applies the full resolved scope together.
- `monthWindow` keeps a valid pinned window when the selected month moves inside it. A size change normally
  re-centers it. Use `windowPeriods` for the resulting span and let the transition manage `from`.
- `isNavigation` pushes history for place, product, mode or evidence changes. A change only to the month, window,
  metric or comparison replaces the entry. Those changes request fresh server models. Updates limited to
  `attention`, `search`, `show` and `sort` replace the entry with shallow routing unless a board is pending.
  `filterParsers` also limits history mirroring to those keys. Keep the mode default for omitted `show`.
  Render navigation progress from `pending`. Copy with `linkToView` to include edits queued for the URL.
- `ViewProvider` saves the original filters with each evidence history entry. Reload and browser navigation restore them.
  A direct evidence link falls back to the current scope. Returning from a citation keeps the current mode.
  Keep history mirroring optional. Restore an origin after a shallow write only if the latest update succeeded
  and the URL still matches. Multiple updates can share a single nuqs promise.
- Keep a queued section jump tied to its requested mode. Cancel it if a new mode or record supersedes it.
  Wait for the matching board before moving focus. Exercise delayed responses in [board focus](../../../../tests/e2e/board-focus.spec.ts).

## Client islands

- [Desk](../../../../components/desk/desk.tsx) passes state and callbacks to the
  [navigation controls](../../../../components/desk/navigation.tsx). They share the shell's client boundary.
- Put `"use client"` at the smallest interactive entry that needs hooks, event handlers or browser APIs. Its
  runtime imports join the client bundle. Pass server-rendered children through a slot.
- Keep ephemeral state with its narrowest owner. Use `surfaceStep` for mutually exclusive overlays and
  `isPanelShown` for floating versus docked behavior. Derive labels, breadcrumbs and announcements from the view.
- For a separate client read, compose one lazy `Future` per independent lifecycle and fork once at its owner.
  Let the feature’s union describe its pending and settled states. Cancel on
  replacement and unmount ([effects](effects.md)). Static server models need no client request state.

## Render every state

Match the owner's union once. End a closed switch with `default: return layout satisfies never` as in `Board`, or
use a typed `Record`. Pass each child the resolved case. An empty filter result names the missing data and how to
clear the filter. Show a genuine zero as zero. Label the dataset's end with `LATEST_PERIOD` where relevant.

## Verify

Use [view tests](../../../../tests/view.test.ts) for parser defaults, conflicting place keys, history and a
serialize/reload round trip with a pinned window. Test URL controls with `NuqsTestingAdapter`, `searchParams` and
`onUrlUpdate`. In the real app, verify that changing a month updates the board, reload preserves the view and
Back restores the previous navigation. Build links with the actual parsers, including `region=eu` and the boolean
evidence flag. Prototype query examples can use different encodings.
