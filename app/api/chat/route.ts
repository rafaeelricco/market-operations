/*
The fixture-backed chat endpoint streams one answer per question.
At startup the route validates the fallback and abstention and separates error triggers from prepared answers.

    POST
        |-- 1. chatRequest --> trimmed question and a view of known ids, or HTTP 400
        |-- 2. fixtureFor  --> name the view the question points at, match a fixture and check its citations
        |-- 3. eventsOf    --> tokens followed by `done`, or a single `error`
        +--> 4. eventStream --> paced server-sent events

Request abort and response cancellation both stop the iterator and release the pacing timer.
*/

export { POST }

import { z } from "zod"
import fixtures from "@/fixtures.json"
import { type ViewContext, coversScope, normalizeQuestion, questionInView, scopeOf, viewContext } from "@/app/api/chat/question-scope"
import { type ChatEvent, chatRequest, doneEvent } from "@api/chat-contract"

const TOKEN_DELAY_MS = 35

const viewedRequest = chatRequest.extend({ context: viewContext.default({}) })

const keywords = z.array(z.string().transform(normalizeQuestion)).default([])
const answer = doneEvent.pick({ citations: true, confidence: true }).extend({ text: z.string() })
const uncited = answer.extend({ citations: z.tuple([]) })
const fallback = z.object({ kind: z.literal("low_confidence"), answer: uncited.extend({ confidence: z.literal("low") }) })
const fixture = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("error"), keywords, error: z.string() }),
  z.object({ kind: z.literal("abstain"), keywords, answer: uncited }),
  z.object({
    kind: z.enum(["normal", "low_confidence"]),
    keywords,
    datedKeywords: keywords,
    quarterToDate: z.boolean().default(false),
    answer,
  }),
])
type Fixture = z.infer<typeof fixture> | z.infer<typeof fallback>

const { default: defaultAnswer, fixtures: entries } = z.object({ default: fallback, fixtures: z.array(fixture) }).parse(fixtures)
const errors = entries.filter((item) => item.kind === "error")
const abstention = entries.find((item) => item.kind === "abstain")
if (!abstention) throw new Error("fixtures.json: missing abstention")
const prepared = entries.filter((item) => item.kind !== "error" && item.kind !== "abstain")

async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch((error: unknown) => {
    if (error instanceof SyntaxError) return null
    throw error
  })
  const input = viewedRequest.safeParse(body)
  if (!input.success) return Response.json({ error: "A question is required." }, { status: 400 })
  const match = fixtureFor(input.data.question, input.data.context)
  return eventStream(eventsOf(match), request.signal)
}

const fixtureFor = (question: string, context: ViewContext): Fixture => {
  const asked = normalizeQuestion(question)
  const mentions = (keyword: string) => asked.includes(keyword)
  const error = errors.find((item) => item.keywords.some(mentions))
  if (error) return error

  const scope = scopeOf(questionInView(asked, context))
  if (scope.type === "outside" || abstention.keywords.some(mentions)) return abstention
  if (scope.type === "malformed") return defaultAnswer

  const match = prepared.find((item) => {
    const supported = item.keywords.includes(scope.phrase) || (scope.dates.length > 0 && item.datedKeywords.includes(scope.phrase))
    return supported && coversScope(scope, item.answer.citations, item.quarterToDate)
  })
  return match ?? defaultAnswer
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
