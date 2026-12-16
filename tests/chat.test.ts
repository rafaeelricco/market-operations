import { afterEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/chat/route";
import fixtures from "@/fixtures.json";
import { chatEvent } from "@api/chat";

const post = (body: string, signal: AbortSignal | null = null) =>
  POST(
    new Request("http://localhost/api/chat", { method: "POST", body, signal }),
  );

const send = (question: string, signal: AbortSignal | null = null) =>
  post(JSON.stringify({ question }), signal);

afterEach(() => {
  vi.useRealTimers();
});

test.each(["{", "{}", '{"question":3}', '{"question":"  "}'])(
  "rejects an invalid body %s before streaming",
  async (body) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "A question is required." });
  },
);

test.each(["force error", "force error 2027"])(
  "streams only the error event for %s",
  async (question) => {
    const response = await send(question);
    expect(await response.text()).toMatch(
      /^data: \{"type":"error","message":".+"\}\n\n$/,
    );
  },
);

test.each([
  ["What is the weather on Mars?", "default"],
  ["What happened in Germany?", "germany-dip"],
  ["  GERMANY and MARKETS TO WATCH  ", "at-risk"],
  ["Will sales grow next year?", "next-year"],
  ["Will sales in Germany grow in 2027?", "next-year"],
  ["Which markets are at risk next quarter?", "next-year"],
  ["APAC in June 2026", "next-year"],
  ["Germany May 2024", "next-year"],
  ["Compare Europe and APAC in 2026-06", "next-year"],
  ["Germany in 2032", "next-year"],
  ["Forecast for Germany in Q3 2026?", "next-year"],
  ["APAC and Europe in 2026 Q4", "next-year"],
  ["APAC and Europe in Q3 of 2026", "next-year"],
  ["Germany in the second half of 2026", "next-year"],
  ["Portfolio summary H2 2026", "next-year"],
  ["Give me a portfolio summary for H1 2026", "summary-long"],
  ["Will Germany grow in 06/2026?", "next-year"],
  ["Germany on 06/01/2026", "next-year"],
  ["Germany on 05/06/2026", "germany-dip"],
  ["Germany on 6-1-2026", "next-year"],
  ["Germany on 2026-05-31", "germany-dip"],
  ["Germany on 2026-06-01", "next-year"],
  ["Germany on 05/31/2024", "next-year"],
  ["Germany on 06/01/2024", "germany-dip"],
  ["Give me a portfolio summary for June 1, 2026", "next-year"],
  ["What will Germany earn next week?", "next-year"],
  ["Which markets are at risk in Q2 2026?", "at-risk"],
  ["Germany in June 2024", "germany-dip"],
  ["Germany in 05/2026", "germany-dip"],
  ["Germany in May 2026", "germany-dip"],
  ["Compare APAC and Europe", "apac-vs-europe"],
  ["Give me a portfolio summary", "summary-long"],
])("streams the exact text and final metadata for %s", async (question, id) => {
  vi.useFakeTimers();
  const fixture = [fixtures.default, ...fixtures.fixtures].find(
    (item) => item.id === id,
  );
  if (!fixture) throw new Error(`Missing fixture ${id}`);
  const response = await send(question);
  expect(response.headers.get("content-type")).toBe("text/event-stream");
  const body = response.text();
  await vi.runAllTimersAsync();
  const frames = (await body).split("\n\n");
  expect(frames.pop()).toBe("");
  const events = frames.map((frame) => {
    expect(frame.startsWith("data: ")).toBe(true);
    return chatEvent.parse(JSON.parse(frame.slice(6)));
  });
  const { text, ...metadata } = fixture.answer;
  expect(events.pop()).toEqual({
    type: "done",
    kind: fixture.kind,
    ...metadata,
  });
  expect(events.length).toBeGreaterThan(1);
  expect(events.every((event) => event.type === "token")).toBe(true);
  expect(
    events.map((event) => event.type === "token" && event.value).join(""),
  ).toBe(text);
});

test("an already aborted request emits no frames or timers", async () => {
  vi.useFakeTimers();
  const response = await send("Germany", AbortSignal.abort());
  expect(await response.text()).toBe("");
  expect(vi.getTimerCount()).toBe(0);
});

test.each(["request abort", "reader cancellation"])(
  "%s interrupts the 35 ms delay and ends the pending read",
  async (action) => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const response = await send("Germany", controller.signal);
    if (!response.body) throw new Error("Expected a streaming response");
    const reader = response.body.getReader();
    const first = await reader.read();
    expect(first.done).toBe(false);
    const delivered = vi.fn();
    const second = reader.read().then(delivered);
    await vi.advanceTimersByTimeAsync(34);
    expect(delivered).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await second;
    expect(delivered).toHaveBeenCalledWith(
      expect.objectContaining({ done: false }),
    );
    const pending = reader.read();
    expect(vi.getTimerCount()).toBe(1);
    if (action === "request abort") controller.abort();
    else await reader.cancel();
    expect(vi.getTimerCount()).toBe(0);
    expect((await pending).done).toBe(true);
    reader.releaseLock();
  },
);
