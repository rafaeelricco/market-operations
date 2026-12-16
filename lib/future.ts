/*
Each fork starts an independent run. Cancelling it suppresses delivery and calls its cleanup.
The promise adapter starts a run without exposing its cancellation handle.
*/

export { type Cancel, Future };

import * as F from "fluture";

type Cancel = () => void;
type Run<E, T> = (
  reject: (error: E) => void,
  resolve: (value: T) => void,
) => Cancel;

type Future<E, T> = {
  fork: Run<E, T>;
  promise(mapError: (error: E) => unknown): Promise<T>;
};

const Future = { create };

function create<E, T>(start: Run<E, T>): Future<E, T> {
  const work = F.Future(start);
  const fork: Run<E, T> = (reject, resolve) => F.fork(reject)(resolve)(work);

  return {
    fork,
    promise: (mapError) =>
      new Promise((resolve, reject) => {
        fork((error) => reject(mapError(error)), resolve);
      }),
  };
}
