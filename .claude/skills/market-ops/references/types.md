# Types

## Rules

- Model the real states and legal transitions. If a guard rules out a combination that cannot occur, tighten
  the type at its owner. Preserve genuine runtime checks for untrusted data and changing external conditions.
- Carry the proof through the call chain. Infer types from the owning schema, preserve generic type parameters
  and use `Pick` or `Extract` to request only the relevant fields or variant.
- Keep outside values `unknown` until [decoded](edge.md). Avoid `any`, unchecked casts and non-null assertions.
  Use `satisfies` to check a value while retaining the precision of its inferred type.
- Look for flags that must change together, fields that exist in only one case, placeholders standing in for
  missing data and strings that can only have a few valid values.

## Impossible combinations

[Place](../../../../domain/view.ts) carries exactly one of portfolio, market or region. Only the latter two carry
an id, each of the right kind. Keep the two nullable URL keys in the query representation. Pass a `Place` to
code that decides what to render.

Likewise, [Surface](../../../../components/desk/surface.ts) makes overlays mutually exclusive. Docked panel visibility
is independent because the panel can sit beside the page while a dialog is open.

## Transitions and narrowest input

The reducer handles all inputs, including stale events. Narrow at that point so a helper cannot act on a
finished turn. These are the argument types of the private `finish` helper in
[domain/chat.ts](../../../../domain/chat.ts).

```ts
type Streaming = Extract<Turn, { status: "streaming" }>;
type Completion = Extract<ChatInput, { type: "done" }>;
```

Prefer a precise destination when only one is legal. Here `done.kind` can also signal failure.
Keep the source variant as a parameter when it proves a transition is legal, even when no fields are copied.
Give optional capabilities to consumers at composition time. For example, `useCopilot` supplies a concrete
`post` function to `readChat`, so the reader never checks whether a network client exists.

## Impossible absence

Represent a missing outcome once. In [overview.ts](../../../../server/overview.ts), `RevenueChange` carries
a previous period and delta together or the `first` case. A fabricated zero would claim revenue was flat.
Preserve zero when it really is the result. See [absence conventions](stack.md#conventions).

## Impossible values

Use the existing literal tuples in [ids.ts](../../../../domain/ids.ts). For a new closed set, derive the union
from an `as const` tuple or a schema. A `Record<Status, T>` checks completeness. Use a validating constructor
or schema for an open-ended value with constraints. Keep raw text and parsed values distinct, as in
[alerts](forms.md). Name units at the boundary, for example `TOKEN_DELAY_MS`. A reporting `Period` is a
dataset month, independent of the viewer's timezone.

## When the type is not yours

If an external API is wider than a proven invariant, check once where the value enters. Name the broken
invariant and fail there. For example, `metricsOf` reports a missing aggregate because [metrics
tests](../../../../tests/metrics.test.ts) establish that every valid scope has records. An unknown URL
id is ordinary input and follows [URL parsing](pages.md).
