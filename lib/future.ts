/*
Each fork starts an independent run. Cancelling it suppresses delivery and calls its cleanup.
*/

export { type Cancel, Future }

import * as F from "fluture"

type Cancel = () => void
type Run<E, T> = (reject: (error: E) => void, resolve: (value: T) => void) => Cancel

type Future<E, T> = { fork: Run<E, T> }

const Future = { create }

function create<E, T>(start: Run<E, T>): Future<E, T> {
  const work = F.Future(start)
  return { fork: (reject, resolve) => F.fork(reject)(resolve)(work) }
}
