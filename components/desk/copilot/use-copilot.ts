/*
The copilot conversation and its active reader.

Each question gets a fresh run id, even when the user repeats the same question.
`ask` sends the scope on screen at that moment. `retry` resends the scope its turn was first asked from.

    ask | retry
        |-- 1. cancelActiveRead
        |-- 2. dispatch    start the next turn with its scope
        +--> 3. readChat   forEach dispatches events, fork reports failure or closure

Stop keeps the partial text. Reset clears the thread. Both cancel the active read.
*/

"use client"

export { type Copilot, useCopilot, chatInputOf }

import { useEffect, useReducer, useRef } from "react"
import { failure } from "@lib/failure"
import type { Cancel } from "@lib/future"
import type { Catalog } from "@domain/catalog"
import type { ChatEvent } from "@api/chat-contract"
import { readChat } from "@api/read-chat"
import { type ChatInput, type ChatState, type Turn, EMPTY_CHAT, chatStep, contextOf } from "@domain/chat"
import { evidenceOf } from "@domain/citations"
import type { Scope } from "@domain/view"

type Copilot = {
  state: ChatState
  ask(question: string): void
  retry(turn: Pick<Turn, "question" | "askedFrom">): void
  stop(): void
  reset(): void
}

const chatInputOf = (event: ChatEvent, run: number, catalog: Catalog): ChatInput => {
  switch (event.type) {
    case "token":
      return { type: "token", run, value: event.value }
    case "error":
      return {
        type: "failed",
        run,
        failure: failure("server", { message: event.message }),
      }
    case "done":
      switch (event.kind) {
        case "abstain":
          return { type: "answered", run, answer: { kind: "abstain" } }
        case "error":
          return { type: "failed", run, failure: failure("answer_failed") }
        case "normal":
        case "low_confidence":
          return {
            type: "answered",
            run,
            answer: {
              kind: event.kind,
              confidence: event.confidence,
              evidence: event.citations.map((citation, i) => evidenceOf(citation, i + 1, catalog)),
            },
          }
        default:
          return event.kind satisfies never
      }
    default:
      return event satisfies never
  }
}

function useCopilot(catalog: Catalog, { place, product, period }: Scope, post: typeof fetch = fetch): Copilot {
  const [state, dispatch] = useReducer(chatStep, EMPTY_CHAT)
  const run = useRef(0)
  const cancel = useRef<Cancel | null>(null)

  const cancelActiveRead = () => {
    cancel.current?.()
    cancel.current = null
  }

  useEffect(() => () => cancel.current?.(), [])

  const start = (question: string, askedFrom: Scope) => {
    cancelActiveRead()
    run.current += 1
    const id = run.current
    const finish = (input: Extract<ChatInput, { type: "failed" | "ended" }>) => {
      if (run.current === input.run) cancel.current = null
      dispatch(input)
    }
    dispatch({ type: "ask", run: id, question, askedFrom })
    cancel.current = readChat({ question, context: contextOf(askedFrom) }, post)
      .forEach((event) => dispatch(chatInputOf(event, id, catalog)))
      .fork(
        (failure) => finish({ type: "failed", run: id, failure }),
        () => finish({ type: "ended", run: id })
      )
  }

  const ask = (question: string) => start(question, { place, product, period })
  const retry = (turn: Pick<Turn, "question" | "askedFrom">) => start(turn.question, turn.askedFrom)

  const stop = () => {
    cancelActiveRead()
    dispatch({ type: "stop", run: run.current })
  }

  const reset = () => {
    cancelActiveRead()
    dispatch({ type: "reset" })
  }

  return { state, ask, retry, stop, reset }
}
