/*
The fixture-backed chat endpoint streams one answer per question.

    POST
        |-- 1. chatRequest --> trimmed question or HTTP 400
        |-- 2. fixtureFor  --> match a fixture and check the requested scope against its citations
        |-- 3. eventsOf    --> tokens followed by `done`, or a single `error`
        +--> 4. eventStream --> paced server-sent events

Request abort and response cancellation both stop the iterator and release the pacing timer.
*/

export { POST }

import { z } from "zod"
import fixtures from "@/fixtures.json"
import { coversScope, normalizeQuestion, scopeOf } from "@/app/api/chat/coverage"
import { type ChatEvent, chatRequest, doneEvent } from "@api/chat"

const TOKEN_DELAY_MS = 35

const keywords = z.array(z.string().toLowerCase()).default([])
const fixture = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("error"), keywords, error: z.string() }),
  z.object({
    kind: z.enum(["normal", "low_confidence", "abstain"]),
    keywords,
    datedKeywords: keywords,
    quarterToDate: z.boolean().default(false),
    answer: doneEvent.pick({ citations: true, confidence: true }).extend({ text: z.string() }),
  }),
])
type Fixture = z.infer<typeof fixture>

const catalog = z.object({ default: fixture, fixtures: z.array(fixture) }).parse(fixtures)

async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch((error: unknown) => {
    if (error instanceof SyntaxError) return null
    throw error
  })
  const input = chatRequest.safeParse(body)
  if (!input.success) return Response.json({ error: "A question is required." }, { status: 400 })
  const match = fixtureFor(input.data.question)
  return eventStream(eventsOf(match), request.signal)
}

function fixtureFor(question: string): Fixture {
  const asked = normalizeQuestion(question)
  const mentions = (keyword: string) => asked.includes(keyword)
  const error = catalog.fixtures.find((item) => item.kind === "error" && item.keywords.some(mentions))
  if (error) return error

  const scope = scopeOf(asked)
  const abstention = catalog.fixtures.find((item) => item.kind === "abstain")
  if (!scope || abstention?.keywords.some(mentions)) return abstention ?? catalog.default

  const match = catalog.fixtures.find((item) => {
    if (item.kind === "error" || item.kind === "abstain") return false
    const supported = item.keywords.includes(scope.phrase) || (scope.dates.length > 0 && item.datedKeywords.includes(scope.phrase))
    return supported && coversScope(scope, item.answer.citations, item.quarterToDate)
  })
  return match ?? catalog.default
}

function* eventsOf(fixture: Fixture): Generator<ChatEvent, void> {
  switch (fixture.kind) {
    case "error":
      yield { type: "error", message: fixture.error }
      return
    case "normal":
    case "low_confidence":
    case "abstain": {
      const { text, ...metadata } = fixture.answer
      for (const [value] of text.matchAll(/\s*\S+\s*|\s+/g)) yield { type: "token", value }
      yield { type: "done", kind: fixture.kind, ...metadata }
      return
    }
    default:
      return fixture satisfies never
  }
}

const encoder = new TextEncoder()

function eventStream(events: Generator<ChatEvent, void>, signal: AbortSignal): Response {
  let cancelDelay: (() => void) | undefined
  const stop = () => {
    signal.removeEventListener("abort", stop)
    events.return()
    cancelDelay?.()
  }
  const body = new ReadableStream<Uint8Array>({
    start() {
      if (signal.aborted) stop()
      else signal.addEventListener("abort", stop)
    },
    pull(controller) {
      const next = events.next()
      if (next.done) {
        stop()
        return controller.close()
      }
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(next.value)}\n\n`))
      if (next.value.type !== "token") return
      return new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, TOKEN_DELAY_MS)
        cancelDelay = () => {
          clearTimeout(timer)
          resolve()
        }
      })
    },
    cancel: stop,
  })
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
    },
  })
}
