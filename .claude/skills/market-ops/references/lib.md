# Core library

Import directly from the owner. [Future tests](../../../../tests/future.test.ts) check independent runs and cancellation.

## Boundary

Keep work and its cancellation handle with the component that starts it. A [server page](pages.md) passes
plain data to client components. Use arrays for ordered values and preserve the feature's absence semantics.
For example, a null product means all products, while a missing previous month means no comparison exists.

## Matching

Match the tag of a domain union and end a closed switch with `default: return value satisfies never`.
Use a complete `Record` for a closed lookup. Keep a feature-specific outcome with the decision that returns it.

## Failure

[`failure`](../../../../lib/failure.ts) produces a shallowly frozen record. The first argument supplies the
`type` tag. Include required facts in the payload, as in `failure("rejected", { status })`.
Use `Failure<"network">` for a cause without a payload. See [errors](errors.md) for recovery and display.

## Future

[`Future.create`](../../../../lib/future.ts) takes a start function that receives reject and resolve callbacks
and returns a cleanup function. Each `fork(reject, resolve)` starts a new run and returns a `Cancel`.
Keep that handle in the [effect owner](effects.md) and cancel on replacement and unmount.
The [reader tests](../../../../tests/read-chat.test.ts) adapt a fork to a promise for assertions about settlement.

## Stream

[`Stream.create`](../../../../lib/stream.ts) takes an async generator factory. Each fork provides a fresh
`AbortSignal`. Yield values of type `T` and return a `StreamEnd<E>` tagged `complete` or `failed`.
Use `return yield*` when delegating so the caller receives the terminal outcome.
`stream.forEach(visit)` returns a lazy `Future<E, void>`. Wire the signal to any pending I/O so cancellation
can unblock a read. Release resources in `finally`. See the [stream tests](../../../../tests/stream.test.ts).
