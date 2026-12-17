# Errors

## Model the outcome

- Return a recoverable failure as data. Use a tagged union for synchronous decisions and
  [`Future<E, T>`](lib.md#future) for work whose owner handles rejection or cancellation. Preserve the typed
  failure in the feature’s failed state.
- Reserve `throw` for broken invariants. [`expectId`](../../../../domain/ids.ts) can throw for an unknown id in
  bundled data. An unknown id in an incoming citation is an expected `unresolved` case.
- Define one [`Failure`](lib.md#failure) variant per distinct cause a caller can act on. Carry the facts needed
  for recovery or display. Build values with `failure("network")` or `failure("rejected", { status })`.
- Match `type` [exhaustively](functions.md). Use the owning module's message function wherever text is needed.
  Reuse [`failureMessage`](../../../../domain/chat.ts) for chat and [`alertSaveMessage`](../../../../domain/alerts.ts)
  for alerts. Keep [retry policy](effects.md#work-that-runs-twice) independent of message wording.

## Catch at the throwing call

Treat caught values as `unknown`. Limit each catch to the platform or library call that can fail. Convert its
documented failure there and let programming errors surface. Keep pure decisions and result-returning parsers
outside the catch.

- [`eventOf`](../../../../src/api/read-chat.ts) catches only JSON syntax errors, then validates the value with
  `chatEvent.safeParse`. A malformed frame ends the read. Skipping it could silently remove part of the answer.
- When a promise rejection or async iterator can carry a typed failure, decode the value at the receiving
  [edge](edge.md). One adapter handles the feature's known failure shape, the library's documented errors
  and a fixed safe case for unrecognized rejections. Avoid casts and assumptions about `.message`.
- Keep raw exceptions, request data and sensitive text out of user messages and failure payloads.

## Unexpected rendering failures

[Page](../../../../app/error.tsx) and [root](../../../../app/global-error.tsx) fallbacks use Next.js
`retry` to request the current selection again. Keep the root fallback independent of the failed layout.
The [reporter](../../../../components/web-vitals.tsx) emits the boundary name with the error digest, or a finite
Web Vital. Each signal matches the [telemetry contract](../../../../src/api/telemetry-contract.ts) and is beaconed
to the [telemetry route](../../../../app/api/telemetry/route.ts), which logs one structured line per valid signal.
Leave exception objects, navigation URLs, prompts, sales figures and performance entries out of these events.
Exercise the [fallback actions](../../../../tests/recovery.test.tsx) and the
[browser reporter](../../../../tests/e2e/web-vitals.spec.ts) when changing either contract.

## Chat boundaries

Preserve the [wire contract](../../../../CONTRACT.md). Distinguish transport failure from a valid event that
reports a failed answer. [`readChat`](../../../../src/api/read-chat.ts) and [`chatStep`](../../../../domain/chat.ts) handle different parts of the flow.

| Input                                                               | Outcome                                                                                                            |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Invalid question                                                    | The route returns HTTP 400 with an `error` string. The reader reports `rejected` with the status.                  |
| Non-OK response or missing body                                     | `rejected` with the response status                                                                                |
| Fetch or body read rejects during an active run                     | `network`                                                                                                          |
| A complete frame has a bad prefix, invalid JSON or an invalid event | `malformed`                                                                                                        |
| A parsed `error` event                                              | `server` with the contract's display message                                                                       |
| A parsed `done` with `kind: "error"`                                | `answer_failed`                                                                                                    |
| Body closes normally while the turn is still streaming              | `cut_off`                                                                                                          |
| Owner cancels                                                       | The reader delivers no further events or settlement. The owner decides whether to stop, replace or reset the turn. |

Check both the [route](../../../../tests/chat-route.test.ts) and the [reader](../../../../tests/read-chat.test.ts) and [transitions](../../../../tests/chat-state.test.ts)
when changing a failure that crosses the wire.
