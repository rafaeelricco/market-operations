// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useCopy } from "@ui/use-copy";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const clipboard = () => {
  const writeText = vi.fn<Clipboard["writeText"]>();
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  return writeText;
};

test("an unavailable clipboard reports failure", async () => {
  vi.stubGlobal("navigator", {});
  const { result } = renderHook(useCopy);
  expect(result.current.status).toBe("idle");
  await act(async () => result.current.copy("one"));
  expect(result.current.status).toBe("failed");
});

test("a rejected write can be retried and reset", async () => {
  const write = clipboard()
    .mockRejectedValueOnce(new DOMException("Denied", "NotAllowedError"))
    .mockResolvedValueOnce();
  const { result } = renderHook(useCopy);
  await act(async () => result.current.copy("one"));
  expect(result.current.status).toBe("failed");
  await act(async () => result.current.copy("two"));
  expect(write).toHaveBeenLastCalledWith("two");
  expect(result.current.status).toBe("copied");
  act(() => result.current.reset());
  expect(result.current.status).toBe("idle");
});

test("a late rejection cannot replace success for the same text", async () => {
  const first = Promise.withResolvers<void>();
  const second = Promise.withResolvers<void>();
  clipboard()
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  const { result } = renderHook(useCopy);
  act(() => result.current.copy("one"));
  expect(result.current.status).toBe("copying");
  act(() => result.current.copy("one"));
  await act(async () => second.resolve());
  expect(result.current.status).toBe("copied");
  await act(async () => first.reject(new Error("Late")));
  expect(result.current.status).toBe("copied");
});

function CopyButton() {
  const { status, copy, reset } = useCopy();
  return (
    <button onClick={() => copy("one")} onBlur={reset}>
      {status}
    </button>
  );
}

test("blur clears feedback even when the write succeeds later", async () => {
  const write = Promise.withResolvers<void>();
  clipboard().mockReturnValueOnce(write.promise);
  render(<CopyButton />);
  const button = screen.getByRole("button");
  fireEvent.click(button);
  expect(button).toHaveTextContent("copying");
  fireEvent.blur(button);
  await act(async () => write.resolve());
  expect(button).toHaveTextContent("idle");
});

test("a write may settle after the control unmounts", async () => {
  const write = Promise.withResolvers<void>();
  clipboard().mockReturnValueOnce(write.promise);
  const { unmount } = render(<CopyButton />);
  fireEvent.click(screen.getByRole("button"));
  unmount();
  await act(async () => write.reject(new Error("Late")));
  expect(screen.queryByRole("button")).toBeNull();
});
