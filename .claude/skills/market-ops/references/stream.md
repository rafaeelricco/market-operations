# Stream

The [wire contract](../../../../CONTRACT.md) and [chat schemas](../../../../src/api/chat-contract.ts) define
`POST /api/chat`. Import `ChatRequest`, `ChatEvent`, `DoneEvent` and `Citation` from the schemas. The
[question scope](../../../../app/api/chat/question-scope.ts) uses wire citations to match fixtures. The
[domain](../../../../domain/citations.ts) resolves them into `Evidence`. When changing the contract,
check both the [route](../../../../app/api/chat/route.ts) and the reader.

## State

[domain/chat.ts](../../../../domain/chat.ts) owns the thread, the pure `chatStep(state, input)`
transition. [The reader](../../../../src/api/read-chat.ts) owns transport and decoding. [Desk](../../../../components/desk/desk.tsx) calls
[useCopilot](../../../../components/desk/copilot/use-copilot.ts) once to own the reducer and active read.
[Conversation](../../../../components/desk/copilot/conversation.tsx) renders the thread and dispatches actions through the hook.
Closing the panel or switching to Attention leaves an existing conversation mounted.
Stop, reset and unmount have separate semantics.
Let the text grow down the page. Follow each new stream until the reader scrolls up or focuses an earlier
reply. Keep the answer visible when the final event appends its sources. Only scroll the conversation viewport.

- Start with `EMPTY_CHAT`. `history` holds settled turns and `active` holds one streaming turn or `null`.
  Render them together with `turnsOf(state)`.
- Each `Turn` carries its run id, question and text, including on failure. Only the last turn can stream.
  Derive busy state with `isBusy(state)` and show thinking while that turn's text is empty.
- Assign a fresh run id on every ask, including a retry of identical text. Capture that id in each callback.
  Key the rendered turns by run id.

## Transition

`chatInputOf` maps wire events to run-tagged inputs. A successful `done` becomes `answered`.
An error event or a `done` with kind `error` becomes `failed`.

| Input                                    | What `chatStep` does                                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `ask`                                    | Keep the thread, mark any streaming turn stopped with its text intact and append a new streaming turn. |
| `token`                                  | Append the token value exactly, including whitespace.                                                  |
| `done` with `normal` or `low_confidence` | Store an answered turn with resolved evidence and confidence.                                          |
| `done` with `abstain`                    | Store an answered refusal without evidence or confidence.                                              |
| `done` with `error`                      | Fail with `answer_failed`.                                                                             |
| `error` event                            | Fail with `server` and preserve its message.                                                           |
| Reader failure                           | Dispatch `failed` with the original `ReadFailure` and keep partial text.                               |
| `ended` while streaming                  | Fail with `cut_off` because the body closed without a terminal event.                                  |
| `stop`                                   | Mark the active turn stopped and keep the partial text.                                                |
| `reset`                                  | Clear the whole thread.                                                                                |

Only `ask` and `reset` act on the whole thread. All other inputs affect only a streaming turn with the same run id.
A late token from a superseded read and an `ended` after a terminal event both leave the state unchanged.

## Reader

1. In `useCopilot.ask`, cancel the old read, allocate the run id and dispatch `ask` before forking
   `readChat({ question, context }, post).forEach(onEvent)`. The injected `post` has type `typeof fetch`.
   `contextOf` encodes the scope the turn was asked from. Retry resends that scope.
2. The route validates the body and returns HTTP 400 for a missing or blank question, a malformed `context` or an unknown context id.
   `viewContext` decodes the ids once. `questionInView` names “here”, “this market”, “this region”, “this product” and “this month” from them.
   A reference it cannot name stays in the question, which then receives the default. It checks error triggers first and abstains
   on recognized projections or valid out-of-range dates. Impossible calendar dates receive the uncited
   low-confidence default. For valid dates, check normalized phrases and citation coverage in fixture order
   before falling back to the same default.
   It streams JSON events in `data: …\n\n` frames. The error fixture
   emits an `error` event. The contract also allows a `done` event with kind `error`.
3. Keep decoding inside `readChat`. Stream UTF-8 across chunks, split on blank lines and buffer the incomplete
   tail. For each complete nonempty frame, check the prefix, parse JSON and validate once with
   `chatEvent.safeParse`. The first bad frame stops delivery with `malformed`. A non-OK response or absent body
   yields `rejected` with its status. Fetch or read rejection becomes `network` ([errors](errors.md)).
4. The hook's `chatInputOf` turns each event into a run-tagged `ChatInput`, resolving [citations](#citations) on
   `done`. The reader returns a [`Stream<ReadFailure, ChatEvent>`](lib.md#stream). Its `forEach` returns a
   `Future<ReadFailure, void>`. Dispatch `failed` on rejection and `ended` on normal body closure.
5. Keep the [cancel function](lib.md#future) in the owner. Stop and reset halt the read before dispatch.
   Unmount also cancels. Cancellation aborts the fetch, cancels an acquired body reader and suppresses both
   further events and settlement. Discard late bodies and release the reader lock on every exit. The route closes its iterator when the response stream is cancelled.

## Citations

Use [domain/citations.ts](../../../../domain/citations.ts). Map each citation to
`evidenceOf(citation, i + 1, catalog)` once, in wire order. The page supplies the plain catalog.
Keep the dataset on the server ([pages](pages.md)).

- A resolved source carries an absolute `Scope`. A market takes precedence over its matching region. Omitting
  both means portfolio. An omitted period defaults to `LATEST_PERIOD`, and an omitted product means all products.
  Pass the whole scope to `onInspect`. The view provider records the prior selection on entry to evidence.
  Desk applies the scope in one update and closes the floating panel. Back restores the prior filters while keeping the current mode.
  Highlight the chip and row together when `view.evidence` and
  `sameScope(view, source.scope)` hold.
- An unknown id or month, inconsistent market and region, or a citation with no scope fields stays unresolved.
  Keep its number and label, falling back to “Source N”. Render it as unavailable without a navigation control.
- `attachCitations` prefers a named product, then a named place, prioritizing a matching month and year
  within each. It falls back to a matching month, then the last sentence. `evidenceScope` summarizes only resolved sources.

## Render

Match `turn.status`, then `answer.kind` where applicable. Use exhaustive [switches](functions.md) with
`satisfies never`. Announce changes to the latest turn through `role="status"` without reading each token aloud.

- Show streamed text and a named Stop control. A stopped turn labels its partial answer and offers Retry.
- For normal and low-confidence answers show scope, confidence, numbered sources and Sales records.
  Empty evidence reads “No cited data”. Low confidence also invites the user to narrow the question or retry.
  Keep long answers expandable after the first two paragraphs.
- An abstention explains the covered date range without projecting beyond it.
- Keep partial text on failure. Use `failureMessage` for the reason and `canRetry` for eligibility.
  Only `network`, `server` and `cut_off` failures offer Retry. A retry asks the same question as a new turn.
- Use `explainQuestion` for Attention and `suggestions` with the prior questions and current scope for the composer.
  Tab accepts a suggestion, Enter sends, Shift+Enter inserts a newline. Respect text composition.

## Verify

- [Route tests](../../../../tests/chat-route.test.ts) and [thread tests](../../../../tests/chat-state.test.ts) and [reader tests](../../../../tests/read-chat.test.ts)
  exercise the real handler, split UTF-8 frames, malformed input, early closure, cancellation and stale run ids.
- [Citation tests](../../../../tests/citations.test.ts) cover resolution and sentence placement.
- [Panel tests](../../../../tests/panel.test.tsx) inject the real route through `useCopilot(catalog, view, route)`.
  Check that Germany source 2 opens March 2026 with all products, even from another selected product.
  Stop mid-answer, ask again, then reset and confirm no late text reappears.
