/*
The copilot conversation and its active reader.

Each question gets a fresh run id, even when the user repeats the same question.

    ask
        |-- 1. cancelActiveRead
        |-- 2. dispatch    start the next turn
        +--> 3. readChat   deliver events for this run via chatInputOf

Stop keeps the partial text. Reset clears the thread. Both cancel the active read.
*/

"use client";

export { type Copilot, useCopilot, chatInputOf };

import { useEffect, useReducer, useRef } from "react";
import { failure } from "@lib/error";
import type { Cancel } from "@lib/future";
import type { Catalog } from "@domain/catalog";
import type { ChatEvent } from "@api/chat";
import { type ReadFailure, readChat } from "@api/read-chat";
import {
  type ChatInput,
  type ChatState,
  EMPTY_CHAT,
  chatStep,
} from "@domain/chat";
import { evidenceOf } from "@domain/citations";

type Copilot = {
  state: ChatState;
  ask(question: string): void;
  stop(): void;
  reset(): void;
};

const chatInputOf = (
  event: ChatEvent,
  run: number,
  catalog: Catalog,
): ChatInput => {
  switch (event.type) {
    case "token":
      return { type: "token", run, value: event.value };
    case "error":
      return {
        type: "failed",
        run,
        failure: failure("server", { message: event.message }),
      };
    case "done":
      switch (event.kind) {
        case "abstain":
          return { type: "answered", run, answer: { kind: "abstain" } };
        case "error":
          return { type: "failed", run, failure: failure("answer_failed") };
        case "normal":
        case "low_confidence":
          return {
            type: "answered",
            run,
            answer: {
              kind: event.kind,
              confidence: event.confidence,
              evidence: event.citations.map((citation, i) =>
                evidenceOf(citation, i + 1, catalog),
              ),
            },
          };
        default:
          return event.kind satisfies never;
      }
    default:
      return event satisfies never;
  }
};

function useCopilot(catalog: Catalog, post: typeof fetch = fetch): Copilot {
  const [state, dispatch] = useReducer(chatStep, EMPTY_CHAT);
  const run = useRef(0);
  const cancel = useRef<Cancel | null>(null);

  const cancelActiveRead = () => {
    cancel.current?.();
    cancel.current = null;
  };

  useEffect(() => () => cancel.current?.(), []);

  const ask = (question: string) => {
    cancelActiveRead();
    run.current += 1;
    const id = run.current;
    const ended = (reason: ReadFailure | null) => {
      if (run.current === id) cancel.current = null;
      dispatch({ type: "ended", run: id, failure: reason });
    };
    dispatch({ type: "ask", run: id, question });
    cancel.current = readChat(question, post, (event) =>
      dispatch(chatInputOf(event, id, catalog)),
    ).fork(ended, () => ended(null));
  };

  const stop = () => {
    cancelActiveRead();
    dispatch({ type: "stop", run: run.current });
  };

  const reset = () => {
    cancelActiveRead();
    dispatch({ type: "reset" });
  };

  return { state, ask, stop, reset };
}
