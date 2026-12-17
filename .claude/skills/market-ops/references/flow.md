# Workflow

## Scope

Keep plans and reviews read-only. Return a concrete plan or prioritized findings with risks.
For implementation, preserve the requested scope and existing contracts.

Read the [stack](stack.md) and the relevant [domain](domain.md) entry. Trace the nearest caller, implementation
and test before editing. The current checkout defines the APIs. If this guide disagrees, verify the difference
against the source and report it. Preserve the [wire contract](../../../../CONTRACT.md) unless the task changes it.

## Run swarms

- As lead, parallelize independent work, including planning and review. Even one reducer can have separate
  questions about its transitions and its callers. Work locally for indivisible tasks or when asked to work alone.
- Give each agent this skill, its scope, the mode and behavior to preserve. Workers do not delegate further.
- Give each file one writer. Keep shared contracts, tokens and integration with the lead. Where work overlaps,
  parallelize read-only investigation. Continue the remaining work locally.
- Collect results and resolve disagreements against the code. For changes spanning boundaries, have a different
  agent check integration, including how the caller handles failure and cancellation. Verify the combined result.
  If delegation is unavailable or disallowed, cover the same questions locally. Report what ran in parallel.

## Steps

1. **Model** real states and legal transitions with the [narrowest types](types.md).
2. **Parse** outside data once at the [edge](edge.md). Preserve the proof through downstream calls.
3. **Decide** with pure functions. Take facts as values, including the current time or a generated id. Return a
   result, new state or description of work. Leave inputs untouched.
4. **Run effects explicitly.** A named owner obtains the inputs, calls the decision and performs the work.
   Supply only the operations it needs. Keep straight-line work simple. See [effects](effects.md) for lifetimes.
5. **Name** values for what they represent and effects for what they do. See [names](names.md).
6. **Write** flat [functions](functions.md) that handle every case.
7. **Review** with the checks below. If a step does not apply, explain why and continue.

## Route

| When touching                                                                                   | Read                              |
| ----------------------------------------------------------------------------------------------- | --------------------------------- |
| Framework APIs, data boundaries or project conventions                                          | [Stack](stack.md)                 |
| Existing decisions, schemas, model builders or selectors                                        | [Domain](domain.md)               |
| Module placement, dependencies, splitting or moving files                                       | [Ownership](ownership.md)         |
| Creating a file, changing ownership, updating imports or exports, writing or reviewing comments | [Documentation](documentation.md) |
| `Failure`, `Future` or `Stream`                                                                 | [Core library](lib.md)            |
| A failure, throw, catch or rejection                                                            | [Errors](errors.md)               |
| State, retries, async work or cleanup                                                           | [Effects](effects.md)             |
| A page, server read, URL selection or client component                                          | [Pages](pages.md)                 |
| Chat request, route, SSE reader, turns or evidence                                              | [Stream](stream.md)               |
| Form input, preview, validation or alert save                                                   | [Forms](forms.md)                 |
| Metrics, charts, maps, tables or number display                                                 | [Data views](data-views.md)       |
| Tokens, components, typography, icons or motion                                                 | [Design](design.md)               |
| Checks, tests, browser proof or skill maintenance                                               | [Verify](verify.md)               |

## Review

1. Is there one owner for each rule and lifetime? Remove redundant state, parameters, layers and fallback paths.
2. Can a type rule out a guard? If the type is outside scope, keep the guard and name its invariant.
3. Is each raw input decoded at its boundary? Does every match fail compilation when a new case needs handling?
4. Do the top-level steps read in order? Do names reveal effects?
5. Can a decision be tested with plain values, without rendering, a clock, a server or a network?
6. For edits, [verify](verify.md) the decision and effect boundary separately. Cover failure, cancellation and late
   completion where applicable. Report anything unverified.
