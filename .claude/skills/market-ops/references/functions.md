# Functions

## Rules

- Give top-level functions explicit return types. Components may infer JSX. Preserve the inferred output of
  schemas and parser builders when a broader annotation would erase literal types.
- Let the top function read as steps. Keep helpers nearby. Prefer early returns and extract a named decision
  when a variable would otherwise be reassigned across branches.
- Pass changing inputs explicitly. Keep stable module constants and private helpers close to the operation.
  A short repetition can be clearer than a shared function that needs unrelated flags.
- Keep transformations pure. Sort a copy of shared rows. Local construction of an index is fine if callers
  cannot mutate it or observe construction in progress.

## Cognitive complexity

The [SonarJS rule](../../../../eslint.complexity.config.mjs) allows 10 per function, including tests and
`lib/`. Run `make lint-complexity` to find violations. Apply the stupid-code approach to the flagged owner.

- Name the decision and its inputs. Return early for completed cases and use exhaustive matches for closed states.
- Separate pure decisions from effects. Keep cancellation, focus, and subscriptions with their lifetime owner.
- Extract independent JSX into private components with typed props. Preserve DOM order, refs and keyboard behavior.
- Split a function where a reader can name a responsibility. Avoid arbitrary fragments, dense boolean expressions,
  score exceptions, threshold increases and lint suppressions.

Recheck the score and run the tests for the behavior you moved.

## The top function reads as steps

The [chat handler](../../../../app/api/chat/route.ts) validates the request body with `chatRequest.safeParse`.
The failure branch returns HTTP 400. The success path has a distinct owner for each step.

```text
fixtureFor(question) → eventsOf(fixture) → eventStream(events, request.signal)
```

Keep fixture matching and event construction testable without starting the response stream.

## Default swallows new states

A catch-all fallback silently accepts new cases. Omitting the default alone can let an inferred function
return `undefined`. Use a typed lookup for one value per key, or narrow every case and check what remains.

```ts
const severity: Record<Status, number> = {
  off_track: 0,
  at_risk: 1,
  on_track: 2,
}
```

- For a union of objects, switch on the tag and end with `default: return event satisfies never`.
- For a literal value or a single object with a union-valued field, check the discriminant itself, as in
  `default: return done.kind satisfies never`. A single-variant object also needs the field check.
- Use the [library matching rules](lib.md#matching) for typed results. A new variant must break compilation
  until every match handles it. A throw or a generic message in the default branch loses that check.

For open platform inputs such as a keyboard event's `key`, a fallback can be intentional.
[`columnForKey`](../../../../components/desk/revenue/revenue-layout.ts) returns `null` for unrelated keys so the browser keeps
its normal behavior.
