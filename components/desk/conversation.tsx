/*
The copilot thread, suggestions and question composer.
The panel retains the unsent draft across tab changes.
*/

export { Conversation };

import type { InspectRecord } from "@desk/surface";
import { useRef, type FormEvent, type KeyboardEvent } from "react";
import { TurnView } from "@desk/answer";
import { suggestions } from "@desk/questions";
import type { Copilot } from "@desk/use-copilot";
import { type Catalog, placeNameOf, productNameOf } from "@domain/catalog";
import { type Turn, isBusy, turnsOf } from "@domain/chat";
import { formatPeriod, formatPeriodLong } from "@domain/format";
import { LATEST_PERIOD, PERIODS } from "@domain/ids";
import type { View } from "@domain/view";
import { GlideList } from "@ui/glide-list";
import { ArrowUp, ArrowUpRight, Database, Stop } from "@ui/icons";
import { Kbd } from "@ui/kbd";
import { cn } from "@ui/utils";

const scopeLabel = (view: View, catalog: Catalog): string =>
  [productNameOf(view.product, catalog), placeNameOf(view.place, catalog)]
    .filter((part) => part !== null)
    .join(" · ");

const announcement = (last: Turn | undefined): string => {
  if (!last) return "";
  switch (last.status) {
    case "streaming":
      return "Generating answer";
    case "stopped":
      return "Stopped. Partial answer.";
    case "failed":
      return "";
    case "answered":
      return "Answer ready";
    default:
      return last satisfies never;
  }
};

function Conversation({
  catalog,
  copilot,
  view,
  draft,
  setDraft,
  onAsk,
  onInspect,
}: {
  catalog: Catalog;
  copilot: Copilot;
  view: View;
  draft: string;
  setDraft(value: string): void;
  onAsk(question: string): void;
  onInspect: InspectRecord;
}) {
  const composer = useRef<HTMLTextAreaElement>(null);
  const turns = turnsOf(copilot.state);
  const busy = isBusy(copilot.state);
  const asked = turns.map((turn) => turn.question);
  const available = suggestions(asked, view.place);
  const offer = !busy && !draft ? available[0] : undefined;
  const starters = available
    .filter((question) => question !== offer)
    .slice(0, turns.length ? 2 : 5);
  const scope = scopeLabel(view, catalog);

  const sendDraft = () => {
    const trimmed = draft.trim();
    if (!trimmed || busy) return;
    setDraft("");
    onAsk(trimmed);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) copilot.stop();
    else sendDraft();
  };
  const keyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Tab" && !event.shiftKey && offer) {
      event.preventDefault();
      setDraft(offer);
    } else if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendDraft();
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Keep the welcome copy visible on short screens and pin live turns to the composer. */}
      <div
        className={cn(
          "flex min-h-0 flex-1 overflow-auto overscroll-contain p-4",
          turns.length ? "flex-col-reverse" : "flex-col justify-end-safe",
        )}
      >
        <div>
          {turns.length === 0 && (
            <div className="pt-1 pb-4">
              <h3 className="font-display text-base leading-snug font-medium">
                Ask about revenue, forecast and growth
              </h3>
              <p className="mt-2 text-ink-2">
                This demo matches your question to prepared answers. Dashboard
                filters don’t change them. Records cover{" "}
                {formatPeriodLong(PERIODS[0])} to{" "}
                {formatPeriodLong(LATEST_PERIOD)}. Select a number to inspect
                its source.
              </p>
            </div>
          )}
          {turns.map((turn) => (
            <TurnView
              key={turn.run}
              turn={turn}
              catalog={catalog}
              view={view}
              busy={busy}
              onRetry={() => onAsk(turn.question)}
              onInspect={onInspect}
            />
          ))}
          {!busy && starters.length > 0 && (
            <div className="mt-1">
              <h4 className="mb-1 text-xs font-medium text-muted">
                {turns.length ? "Follow up" : "Try"}
              </h4>
              <GlideList className="-mx-2 grid">
                {starters.map((question) => (
                  <button
                    key={question}
                    type="button"
                    data-glide-item
                    onClick={() => onAsk(question)}
                    className="flex min-h-9 w-full pointer-coarse:min-h-11 items-center justify-between gap-2 rounded-control p-2 text-left text-ink-2 hover:text-ink"
                  >
                    {question}
                    <ArrowUpRight
                      size={14}
                      aria-hidden
                      className="text-muted"
                    />
                  </button>
                ))}
              </GlideList>
            </div>
          )}
        </div>
      </div>
      <form
        onSubmit={submit}
        className="mx-1 mb-1 flex-none rounded-inset bg-surface-2 p-1 shadow-ring"
      >
        <div className="relative rounded-chip bg-surface shadow-ring transition-shadow focus-within:ring-1 focus-within:ring-ink-2">
          <textarea
            ref={composer}
            rows={2}
            enterKeyHint="send"
            aria-label="Ask the copilot"
            aria-describedby={offer ? "copilot-offer" : undefined}
            placeholder={offer ? "" : "Ask a question"}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={keyDown}
            className="block min-h-16 w-full resize-none bg-transparent p-3 text-sm leading-normal text-ink outline-none placeholder:text-muted"
          />
          {offer && (
            <>
              <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start gap-2 text-sm leading-normal text-muted">
                <span aria-hidden className="flex-1">
                  {offer}
                </span>
                <span aria-hidden className="pointer-coarse:hidden">
                  <Kbd>Tab</Kbd>
                </span>
                <button
                  type="button"
                  aria-label={`Use suggested question: ${offer}`}
                  className="pointer-events-auto -mr-2 hidden min-h-11 min-w-11 rounded-chip bg-surface-2 text-xs font-medium text-ink pointer-coarse:block"
                  onClick={() => {
                    setDraft(offer);
                    composer.current?.focus({ preventScroll: true });
                  }}
                >
                  Use
                </button>
              </div>
              <span id="copilot-offer" className="sr-only">
                Suggested: {offer}.{" "}
                <span className="pointer-coarse:hidden">
                  Press Tab to use it.
                </span>
              </span>
            </>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 pt-1 pl-2">
          <div className="min-w-0 text-xs text-muted">
            <div className="flex items-center gap-1">
              <Database size={14} aria-hidden className="shrink-0" />
              <span className="truncate">
                Dashboard · {scope} · {formatPeriod(view.period)}
              </span>
            </div>
            Only your question is sent.
          </div>
          <button
            type="submit"
            aria-label={busy ? "Stop generating" : "Send question"}
            disabled={!busy && !draft.trim()}
            className="grid size-8 pointer-coarse:size-11 flex-none place-items-center rounded-chip bg-action text-surface transition-colors disabled:cursor-not-allowed disabled:bg-recessed disabled:text-muted"
          >
            {busy ? (
              <Stop size={14} aria-hidden />
            ) : (
              <ArrowUp size={16} aria-hidden />
            )}
          </button>
        </div>
      </form>
      <p role="status" className="sr-only">
        {announcement(turns.at(-1))}
      </p>
    </div>
  );
}
