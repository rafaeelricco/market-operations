# Effects

## Ownership

- Give each fact one owner. Other components read it or ask that owner to change it. Combine facts that must
  move together, such as the selected month and its window in [`changeView`](../../../../domain/view.ts).
  Independent operations such as a chat run and an alert save keep separate progress, failures and cleanup.
- Derive values during render. [`isBusy`](../../../../domain/chat.ts) checks the active turn.
  [`visibleRules`](../../../../domain/alerts.ts) derives the optimistic list from saved rules and the current submit.
  Keeping another list in state would require synchronizing it after every outcome.
- Pass time, generated ids and other facts to pure decisions. Construct optional capabilities once at the
  boundary that knows whether they exist. Supply only the operations a caller needs.

## When a transition starts work

A named owner receives input, dispatches the start event, then runs the effect and feeds its outcome back as a
typed event. Dispatch first so even an immediate reply follows its start. Keep reducers pure. For branching
workflows where the decision itself selects work, return `(next state, effects)` and let the owner run those
descriptions. A straight-line event handler needs no additional framework.

[`useCopilot`](../../../../components/desk/copilot/use-copilot.ts) owns the [chat](stream.md) run. The run id distinguishes
two identical questions.

| Event                       | Owner's work                                    | Pure transition                               |
| --------------------------- | ----------------------------------------------- | --------------------------------------------- |
| Ask B while A streams       | Cancel A, dispatch `ask` for B, fork `readChat` | Keep A's partial text as stopped and append B |
| Late token or failure for A | No additional work                              | Ignore it because A is no longer streaming    |
| Stop B                      | Cancel B and dispatch `stop` for its run        | Retain B's partial text as stopped            |
| Reset                       | Cancel and dispatch `reset`                     | Return `EMPTY_CHAT`                           |

## Cancellation and cleanup

Keep the [`Cancel`](lib.md#future) at the lifetime owner. Invoke it when work is superseded or the owner goes
away. Abort the underlying operation where supported. If completion can still arrive, accept it only for the
active run and relevant scope. Cancelled work must leave no pending subscriptions, timers or callbacks that
can update state.

Wait for a completion event, response or transition end. Use a deadline only for recovery. A delay cannot prove
that work finished. Pair imperative setup with cleanup in the same lifecycle, including observer disconnection,
resource release and focus restoration where applicable.

## Work that runs twice

Separate these guarantees when reviewing a [save](forms.md).

| Risk                        | Decision                                                                                                                                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Double submit               | Reserve the active attempt before starting work and disable controls. A reducer ignoring a second event alone cannot stop an effect that already started.      |
| Duplicate rule              | `isDuplicate` checks saved rules by scope, measure and direction. Surface the field error and skip the effect.                                                 |
| Transient failure           | Retry `unavailable` with the failed rule and its original id. For chat use `canRetry` and start a new run.                                                     |
| Repeating a completed write | A stable id only protects a replay if the write owner recognizes it and applies the effect once. Check the actual guarantee before enabling automatic retries. |

[`useAlertSave`](../../../../components/desk/alerts/use-alert-save.ts) reserves the attempt synchronously and checks
it before dispatching success and calling `onSaved`. A retry starts a new attempt for the same rule id.
Closing the sheet cancels the active save and prevents late validation from starting another one.
`visibleRules` only controls display.

For persistent writes, require the destination to deduplicate by a stable key or record completion atomically
with the write. Never infer success or rollback from cancellation alone.

Test the transition with plain values. Exercise the effect separately with controlled completion, including a
late result after replacement, cancellation during a read, and a failed save followed by a single successful
retry. See [chat tests](../../../../tests/chat-state.test.ts) and [alert tests](../../../../tests/alert-sheet.test.tsx).
