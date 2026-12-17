/*
The copilot thread and the rules for completing, stopping and retrying a turn.
Only a streaming turn accepts events for its run. A new question preserves the previous turn's partial text.
When the body closes without a terminal event, `chatStep` marks the active turn as `cut_off`.
Each turn keeps the dashboard scope it was asked from. `contextOf` encodes that scope for the request.
*/

export { type Answer, type ChatFailure, type Turn, type ChatState, type ChatInput, EMPTY_CHAT, chatStep, contextOf, turnsOf, isBusy, failureMessage, canRetry }

import { type Failure as Fail, failure } from "@lib/failure"
import type { ChatContext, DoneEvent } from "@api/chat-contract"
import type { ReadFailure } from "@api/read-chat"
import type { Evidence } from "@domain/citations"
import type { Scope } from "@domain/view"

type Answer =
  | {
      kind: "normal" | "low_confidence"
      evidence: Evidence[]
      confidence: DoneEvent["confidence"]
    }
  | { kind: "abstain" }

type AnswerFailure = Fail<"server", { message: string }> | Fail<"answer_failed">

type ChatFailure = ReadFailure | AnswerFailure | Fail<"cut_off">

type Asked = { run: number; question: string; askedFrom: Scope; text: string }
type StreamingTurn = Asked & { status: "streaming" }
type SettledTurn = (Asked & { status: "stopped" }) | (Asked & { status: "answered"; answer: Answer }) | (Asked & { status: "failed"; failure: ChatFailure })
type Turn = StreamingTurn | SettledTurn

type ChatState = {
  history: readonly SettledTurn[]
  active: StreamingTurn | null
}

type ChatInput =
  | { type: "ask"; run: number; question: string; askedFrom: Scope }
  | { type: "token"; run: number; value: string }
  | { type: "answered"; run: number; answer: Answer }
  | { type: "failed"; run: number; failure: AnswerFailure | ReadFailure }
  | { type: "ended"; run: number }
  | { type: "stop"; run: number }
  | { type: "reset" }

const EMPTY_CHAT: ChatState = { history: [], active: null }

function chatStep(state: ChatState, input: ChatInput): ChatState {
  const { history, active } = state
  if (input.type === "reset") return EMPTY_CHAT
  if (input.type === "ask")
    return {
      history: active ? [...history, stoppedTurn(active)] : history,
      active: {
        status: "streaming",
        run: input.run,
        question: input.question,
        askedFrom: input.askedFrom,
        text: "",
      },
    }
  if (!active || active.run !== input.run) return state
  switch (input.type) {
    case "token":
      return {
        history,
        active: { ...active, text: active.text + input.value },
      }
    case "answered":
      return withSettledTurn(history, {
        ...active,
        status: "answered",
        answer: input.answer,
      })
    case "failed":
      return withSettledTurn(history, { ...active, status: "failed", failure: input.failure })
    case "ended":
      return withSettledTurn(history, { ...active, status: "failed", failure: failure("cut_off") })
    case "stop":
      return withSettledTurn(history, stoppedTurn(active))
    default:
      return input satisfies never
  }
}

const stoppedTurn = (turn: StreamingTurn): SettledTurn => ({
  ...turn,
  status: "stopped",
})

const withSettledTurn = (history: readonly SettledTurn[], turn: SettledTurn): ChatState => ({ history: [...history, turn], active: null })

const contextOf = ({ place, product, period }: Scope): ChatContext => ({
  marketId: place.type === "market" ? place.id : undefined,
  regionId: place.type === "region" ? place.id : undefined,
  productId: product ?? undefined,
  period,
})

const turnsOf = ({ history, active }: ChatState): readonly Turn[] => (active ? [...history, active] : history)

const isBusy = (state: ChatState): boolean => state.active !== null

function failureMessage(reason: ChatFailure): string {
  switch (reason.type) {
    case "rejected":
      return reason.status === 400 ? "Type a question first." : `The assistant refused the request (${reason.status}).`
    case "server":
      return reason.message
    case "answer_failed":
      return "The assistant could not produce an answer."
    case "malformed":
      return "The answer arrived garbled, so it was stopped."
    case "cut_off":
      return "The answer was cut off before it finished."
    case "network":
      return "The connection dropped."
    default:
      return reason satisfies never
  }
}

function canRetry(reason: ChatFailure): boolean {
  switch (reason.type) {
    case "network":
    case "server":
    case "cut_off":
      return true
    case "rejected":
    case "answer_failed":
    case "malformed":
      return false
    default:
      return reason satisfies never
  }
}
