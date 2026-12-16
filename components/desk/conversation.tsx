/*
The copilot thread, suggestions and question composer.
The panel retains the unsent draft across tab changes.
Each new run follows the live text until the reader scrolls up or focuses an earlier answer.
When the stream ends, the reply stays in view as records and follow-ups appear beneath it.
*/

export { Conversation };

import type { InspectRecord } from "@desk/surface";
import {
  useLayoutEffect,
  useRef,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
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

function revealReply(viewport: HTMLElement, content: HTMLElement): void {
  const turn = content.querySelector("article:last-of-type");
  if (!turn) return;
  const bounds = viewport.getBoundingClientRect();
  const frame = turn.getBoundingClientRect();
  const records = turn.querySelector("section");
  const end = records?.getBoundingClientRect().top ?? frame.bottom;
  const clippedTop = Math.min(0, frame.top - bounds.top);
  viewport.scrollTop += Math.max(end - bounds.bottom, clippedTop);
}

type ReadingPosition = { run: number; top: number | null; pinned: boolean };

function useConversationScroll(
  run: number | undefined,
  streaming: boolean,
): {
  viewport: RefObject<HTMLElement | null>;
  content: RefObject<HTMLDivElement | null>;
} {
  const viewport = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const position = useRef<ReadingPosition | null>(null);

  useLayoutEffect(() => {
    const area = viewport.current;
    const thread = content.current;
    if (!area || !thread) return;
    if (run === undefined) {
      position.current = null;
      area.scrollTop = 0;
      return;
    }

    if (position.current?.run !== run)
      position.current = { run, top: null, pinned: true };
    const reader = position.current;
    let active = true;
    const track = () => {
      if (!area.clientHeight || !area.clientWidth) {
        reader.top = null;
        return;
      }
      const gap = area.scrollHeight - area.clientHeight - area.scrollTop;
      if (gap <= 1) reader.pinned = true;
      else if (reader.top !== null && area.scrollTop < reader.top)
        reader.pinned = false;
      reader.top = area.scrollTop;
    };
    const observer = new ResizeObserver(() => {
      if (!active) return;
      track();
      if (reader.top === null) return;
      if (!streaming) disconnect();
      if (thread.contains(document.activeElement)) reader.pinned = false;
      if (!reader.pinned) return;
      if (streaming) area.scrollTop = area.scrollHeight - area.clientHeight;
      else revealReply(area, thread);
      reader.top = area.scrollTop;
    });
    const disconnect = () => {
      active = false;
      area.removeEventListener("scroll", track);
      observer.disconnect();
    };
    observer.observe(area);
    observer.observe(thread);
    if (streaming) area.addEventListener("scroll", track);
    return disconnect;
  }, [run, streaming]);
  return { viewport, content };
}

function Conversation({
  hidden,
  catalog,
  copilot,
  view,
  draft,
  setDraft,
  onAsk,
  onInspect,
}: {
  hidden: boolean;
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
  const last = turns.at(-1);
  const { viewport, content } = useConversationScroll(last?.run, busy);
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
    <div hidden={hidden} className="flex min-h-0 flex-1 flex-col">
      <section
        ref={viewport}
        aria-label="Conversation history"
        tabIndex={0}
        className={cn(
          "flex min-h-0 flex-1 flex-col overflow-auto overscroll-contain p-4 focus-visible:-outline-offset-2",
          !turns.length && "justify-end-safe",
        )}
      >
        <div ref={content} className="flex-none">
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
      </section>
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
        {announcement(last)}
      </p>
    </div>
  );
}
