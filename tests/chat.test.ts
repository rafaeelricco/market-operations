import { expect, test } from "vitest";
import { POST } from "@/app/api/chat/route";
import fixtures from "@/fixtures.json";
import { chatEvent } from "@/lib/chat";

function send(question: string) {
  return POST(new Request("http://localhost/api/chat", {
    method: "POST",
    body: JSON.stringify({ question }),
  }));
}

test("rejects a blank question", async () => {
  expect((await send("  ")).status).toBe(400);
});

test("streams only the error event on a simulated failure", async () => {
  const response = await send("force error");
  expect(await response.text()).toMatch(/^data: \{"type":"error","message":".+"\}\n\n$/);
});

test("streams the original words and finishes with evidence", async () => {
  const response = await send("What happened in Germany?");
  expect(response.headers.get("content-type")).toBe("text/event-stream");
  const frames = (await response.text()).trimEnd().split("\n\n");
  const events = frames.map((frame) => chatEvent.parse(JSON.parse(frame.slice(6))));
  const answer = fixtures.fixtures.find((item) => item.id === "germany-dip")!.answer;
  const { text, ...metadata } = answer;
  expect(events.pop()).toEqual({ type: "done", kind: "normal", ...metadata });
  expect(events.length).toBeGreaterThan(1);
  expect(events.map((event) => event.type === "token" && event.value).join("")).toBe(text);
});
