import { describe, expect, expectTypeOf, test, vi } from "vitest";
import { type Failure, failure } from "@lib/error";
import { Future } from "@lib/future";
import { type Result, andThen } from "@lib/result";

describe("Result", () => {
  test("andThen passes the value on success and stops at the first failure", () => {
    const half = vi.fn((n: number): Result<string, number> =>
      n % 2 === 0
        ? { ok: true, value: n / 2 }
        : { ok: false, error: `${n} is odd` },
    );
    const first = half(6);
    const second = andThen(first, half);
    expect(second).toEqual({ ok: false, error: "3 is odd" });
    expect(andThen(second, half)).toBe(second);
    expect(half.mock.calls).toEqual([[6], [3]]);
  });
});

describe("Failure", () => {
  test("preserves the literal tag and freezes the payload fields", () => {
    const rejected = failure("rejected", { status: 400 });
    expectTypeOf(rejected).toEqualTypeOf<
      Failure<"rejected", { status: number }>
    >();
    expect(rejected).toEqual({ type: "rejected", status: 400 });
    expect(Object.isFrozen(rejected)).toBe(true);
    expect(failure("network")).toEqual({ type: "network" });
  });

  test("an explicit payload type requires the payload and reserves the tag", () => {
    type Args = Parameters<typeof failure<"rejected", { status: number }>>;
    expectTypeOf<["rejected", { status: number }]>().toExtend<Args>();
    expectTypeOf<["rejected"]>().not.toExtend<Args>();
    expectTypeOf<
      ["rejected", { status: number; type: string }]
    >().not.toExtend<Args>();
    expectTypeOf(failure("rejected")).not.toExtend<
      Failure<"rejected", { status: number }>
    >();
  });
});

describe("Future", () => {
  test("fork starts independent runs and cancellation silences only its run", () => {
    const cleanup = vi.fn();
    const runs: Array<(value: number) => void> = [];
    const work = Future.create<string, number>((_reject, resolve) => {
      runs.push(resolve);
      return cleanup;
    });
    const success = vi.fn();
    const rejected = vi.fn();
    expect(runs).toHaveLength(0);
    const cancel = work.fork(rejected, success);
    work.fork(rejected, success);
    expect(runs).toHaveLength(2);
    cancel();
    cancel();
    runs.forEach((resolve, index) => resolve(index));
    expect(cleanup).toHaveBeenCalledOnce();
    expect(success).toHaveBeenCalledExactlyOnceWith(1);
    expect(rejected).not.toHaveBeenCalled();
  });

  test("a promise keeps success values and maps only rejections", async () => {
    const success = Future.create<string, number>((_reject, resolve) => {
      resolve(3);
      return () => {};
    });
    const rejected = Future.create<string, number>((reject) => {
      reject("offline");
      return () => {};
    });
    const mapError = vi.fn((reason: string) => new Error(reason));
    await expect(success.promise(mapError)).resolves.toBe(3);
    expect(mapError).not.toHaveBeenCalled();
    await expect(rejected.promise(mapError)).rejects.toThrow("offline");
    expect(mapError).toHaveBeenCalledExactlyOnceWith("offline");
  });
});
