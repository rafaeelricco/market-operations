# Core library

Import directly from the owner. [Library tests](../../../../tests/lib-core.test.ts) exercise these contracts.

## Boundary

Keep work and its cancellation handle with the component that starts it. A [server page](pages.md) passes
plain data to client components. Use arrays for ordered values and preserve the feature's absence semantics.
For example, a null product means all products, while a missing previous month means no comparison exists.

## Matching

Match the tag of a domain union and end a closed switch with `default: return value satisfies never`.
Use a complete `Record` for a closed lookup. Narrow a result with its `ok` field.

## Failure

[`failure`](../../../../lib/error.ts) produces a shallowly frozen record. The first argument supplies the
`type` tag. Include required facts in the payload, as in `failure("rejected", { status })`.
Use `Failure<"network">` for a cause without a payload. See [errors](errors.md) for recovery and display.

## Result

[`Result<E, T>`](../../../../lib/result.ts) is either `{ ok: true, value: T }` or `{ ok: false, error: E }`.
`andThen(result, next)` passes success to another fallible decision and preserves the first error.
The [chat reader](../../../../src/api/read-chat.ts) uses it to decode and validate frames.

## Future

[`Future.create`](../../../../lib/future.ts) takes a start function that receives reject and resolve callbacks
and returns a cleanup function. Each `fork(reject, resolve)` starts a new run and returns a `Cancel`.
Keep that handle in the [effect owner](effects.md) and cancel on replacement and unmount.
The promise adapter takes an error mapper and starts work without exposing a cancel handle.
