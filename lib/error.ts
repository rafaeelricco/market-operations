/*
Domain failures are shallowly frozen records. Only the constructor supplies the tag.
*/

export { type Failure, failure };

type Failure<K extends string, P extends object = object> = Readonly<
  P & { type: K }
>;

function failure<K extends string>(type: K): Failure<K>;
function failure<K extends string, P extends object>(
  type: K,
  payload: P & { type?: never },
): Failure<K, P>;
function failure(type: string, payload?: object) {
  return Object.freeze({ ...payload, type });
}
