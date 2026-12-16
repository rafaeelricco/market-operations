/*
The fixture-backed chat endpoint streams one answer per question.

    POST
        |-- 1. chatRequest --> trimmed question or HTTP 400
        |-- 2. fixtureFor  --> match a fixture, then check coverage unless simulating an error
        |-- 3. eventsOf    --> tokens followed by `done`, or a single `error`
        +--> 4. eventStream --> paced server-sent events

Request abort and response cancellation both stop the iterator and release the pacing timer.
*/

export { POST };

import { z } from "zod";
import fixtures from "@/fixtures.json";
import { formatPeriodTick, formatPeriodLong } from "@domain/format";
import { PERIODS, type Period } from "@domain/ids";
import { type ChatEvent, chatRequest, doneEvent } from "@api/chat";

const TOKEN_DELAY_MS = 35;

const keywords = z.array(z.string().toLowerCase()).default([]);
const fixture = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("error"), keywords, error: z.string() }),
  z.object({
    kind: z.enum(["normal", "low_confidence", "abstain"]),
    keywords,
    answer: doneEvent
      .pick({ citations: true, confidence: true })
      .extend({ text: z.string() }),
  }),
]);
type Fixture = z.infer<typeof fixture>;

const catalog = z
  .object({ default: fixture, fixtures: z.array(fixture) })
  .parse(fixtures);

async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch((error: unknown) => {
    if (error instanceof SyntaxError) return null;
    throw error;
  });
  const input = chatRequest.safeParse(body);
  if (!input.success)
    return Response.json({ error: "A question is required." }, { status: 400 });
  const match = fixtureFor(input.data.question);
  return eventStream(eventsOf(match), request.signal);
}

// A quarter is covered if it contains at least one reporting month.
function labelsFor(period: Period): string[] {
  const month = Number(period.slice(5));
  return [
    String(month),
    period.slice(5),
    `q${Math.ceil(month / 3)}`,
    month <= 6 ? "h1" : "h2",
    month <= 6 ? "first half" : "second half",
    formatPeriodTick(period).toLowerCase(),
    formatPeriodLong(period).slice(0, -5).toLowerCase(),
  ];
}

const labels = [...new Set(PERIODS.flatMap(labelsFor))].join("|");
const coverage = new Set(
  PERIODS.flatMap((period) => {
    const year = period.slice(0, 4);
    return [year, ...labelsFor(period).map((label) => `${year}-${label}`)];
  }),
);
const year = "(?:19|20|21)\\d{2}";
// Read US numeric dates month first, so 06/01/2026 cannot match January 2026.
// The same optional day covers written dates like June 1, 2026.
const day = "(?:[ /-]\\d{1,2}(?:st|nd|rd|th)?)?";
const calendarDate = new RegExp(
  `\\b(?:(${labels})\\.?${day}(?: of)?[,/ -]+(${year})|(${year})(?:[/ -]+(${labels}))?)\\b`,
  "g",
);

function outsideCoverage(asked: string): boolean {
  for (const [, before, last, first, after] of asked.matchAll(calendarDate)) {
    const key = [first ?? last, before ?? after].filter(Boolean).join("-");
    if (!coverage.has(key)) return true;
  }
  return false;
}

function fixtureFor(question: string): Fixture {
  const asked = question.toLowerCase();
  const match =
    catalog.fixtures.find(({ keywords }) =>
      keywords.some((keyword) => asked.includes(keyword)),
    ) ?? catalog.default;
  if (match.kind === "error" || !outsideCoverage(asked)) return match;
  return (
    catalog.fixtures.find(({ kind }) => kind === "abstain") ?? catalog.default
  );
}

function* eventsOf(fixture: Fixture): Generator<ChatEvent, void> {
  switch (fixture.kind) {
    case "error":
      yield { type: "error", message: fixture.error };
      return;
    case "normal":
    case "low_confidence":
    case "abstain": {
      const { text, ...metadata } = fixture.answer;
      for (const [value] of text.matchAll(/\s*\S+\s*|\s+/g))
        yield { type: "token", value };
      yield { type: "done", kind: fixture.kind, ...metadata };
      return;
    }
    default:
      return fixture satisfies never;
  }
}

const encoder = new TextEncoder();

function eventStream(
  events: Generator<ChatEvent, void>,
  signal: AbortSignal,
): Response {
  let cancelDelay: (() => void) | undefined;
  const stop = () => {
    signal.removeEventListener("abort", stop);
    events.return();
    cancelDelay?.();
  };
  const body = new ReadableStream<Uint8Array>({
    start() {
      if (signal.aborted) stop();
      else signal.addEventListener("abort", stop);
    },
    pull(controller) {
      const next = events.next();
      if (next.done) {
        stop();
        return controller.close();
      }
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify(next.value)}\n\n`),
      );
      if (next.value.type !== "token") return;
      return new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, TOKEN_DELAY_MS);
        cancelDelay = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    },
    cancel: stop,
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
