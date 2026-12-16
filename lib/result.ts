/*
The result of a fallible decision. A failed step skips the next decision and keeps the original error.
*/

export { type Result, andThen };

type Result<E, T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

const andThen = <E, T, U>(
  result: Result<E, T>,
  next: (value: T) => Result<E, U>,
): Result<E, U> => (result.ok ? next(result.value) : result);
