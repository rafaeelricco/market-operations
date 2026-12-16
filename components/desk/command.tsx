/*
The command menu routes a search result to a market, the copilot or the alert sheet.

Arrow keys move the highlighted result while focus stays in the search field. Activating a result closes
the menu before running its command.
*/

"use client";

export { CommandMenu };

import { ScrollArea } from "@ui/scroll-area";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { useView } from "@desk/use-view";
import { formatPeriod } from "@domain/format";
import { LATEST_PERIOD } from "@domain/ids";
import { Search, X } from "@ui/icons";
import { Kbd } from "@ui/kbd";
import type { Catalog, MarketSnapshot } from "@domain/catalog";
import { commandItems, wrapIndex, type CommandItem } from "@desk/command-items";
import { useDialog } from "@ui/use-dialog";
import { cn } from "@ui/utils";

const VERBS: Record<CommandItem["type"], string> = {
  market: "Open",
  ask: "Ask",
  alerts: "Open",
};

function CommandMenu({
  catalog,
  snapshots,
  onClose,
  onAsk,
  onOpenAlerts,
}: {
  catalog: Catalog;
  snapshots: MarketSnapshot[];
  onClose(): void;
  onAsk(question: string): void;
  onOpenAlerts(): void;
}) {
  const { view, update } = useView();
  const dialog = useDialog();
  const id = useId();
  const results = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const items = commandItems(query, catalog, snapshots);
  const current = items[Math.min(active, items.length - 1)];
  const rowId = (item: CommandItem) => `${id}-${item.key}`;

  function run(item: CommandItem) {
    onClose();
    switch (item.type) {
      case "market":
        update({
          place: { type: "market", id: item.id },
          product: null,
          evidence: false,
        });
        return;
      case "ask":
        onAsk(item.question);
        return;
      case "alerts":
        onOpenAlerts();
        return;
      default:
        return item satisfies never;
    }
  }

  function move(step: number) {
    const next = wrapIndex(
      Math.min(active, items.length - 1),
      step,
      items.length,
    );
    setActive(next);
    const item = items[next];
    if (item)
      document
        .getElementById(rowId(item))
        ?.scrollIntoView({ block: "nearest" });
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      move(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter" && current) {
      event.preventDefault();
      run(current);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Jump to"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        "mx-auto mt-[min(6rem,10dvh)] max-h-[min(30rem,76dvh)] w-140 max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-frame bg-surface p-0 text-ink shadow-floating open:flex",
        "backdrop:bg-ink/28 [@media(max-height:450px)]:mt-2 [@media(max-height:450px)]:max-h-[calc(100dvh-1rem)]",
      )}
    >
      <div className="flex h-12 flex-none items-center gap-2 border-b pl-4 pr-1 text-muted">
        <Search size={16} aria-hidden />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-describedby={`${id}-period`}
          aria-autocomplete="list"
          aria-activedescendant={current ? rowId(current) : undefined}
          aria-label="Jump to a market or ask the copilot"
          placeholder="Find a market or ask"
          enterKeyHint="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            if (results.current) results.current.scrollTop = 0;
          }}
          onKeyDown={onKey}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted"
        />
        <button
          type="button"
          aria-label="Close search"
          onClick={onClose}
          className="hidden size-11 flex-none place-items-center rounded-control text-ink-2 hover:bg-hover max-md:grid pointer-coarse:grid [@media(max-height:450px)]:grid"
        >
          <X size={16} aria-hidden />
        </button>
      </div>
      <p id={`${id}-period`} className="flex-none px-4 pt-3 text-xs text-muted">
        Market status · {formatPeriod(LATEST_PERIOD)}
        {view.period !== LATEST_PERIOD && (
          <span> · Opens in {formatPeriod(view.period)}</span>
        )}
      </p>
      <ScrollArea
        viewportProps={{
          ref: results,
          id: `${id}-list`,
          role: "listbox",
          "aria-label": "Results",
          tabIndex: -1,
        }}
        className="flex-auto"
        contentClassName="@container p-2"
      >
        {items.map((item, i) => (
          <div key={item.key} role="presentation">
            {item.group !== items[i - 1]?.group && (
              <div
                role="presentation"
                className="px-2 pt-2 pb-1 text-xs font-medium text-muted"
              >
                {item.group}
              </div>
            )}
            <div
              id={rowId(item)}
              role="option"
              aria-selected={item === current}
              onPointerMove={(event) => {
                if (event.pointerType === "mouse" && i !== active) setActive(i);
              }}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => run(item)}
              className={cn(
                "flex min-h-8 cursor-pointer items-center justify-between gap-4 rounded-control px-2 pointer-coarse:min-h-11",
                item.type !== "market" &&
                  "@max-sm:flex-col @max-sm:items-start @max-sm:gap-0.5 @max-sm:py-2",
                item === current ? "bg-selected text-ink" : "text-ink-2",
              )}
            >
              <span className="max-w-full truncate font-medium">
                {item.label}
              </span>
              <span className="min-w-0 max-w-full truncate">{item.detail}</span>
            </div>
          </div>
        ))}
      </ScrollArea>
      <div
        aria-hidden="true"
        className="flex h-11 flex-none items-center gap-4 border-t px-4 text-xs text-muted max-md:hidden pointer-coarse:hidden [@media(max-height:450px)]:hidden"
      >
        <span className="flex items-center gap-1 whitespace-nowrap">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
          Move
        </span>
        <span className="flex items-center gap-1 whitespace-nowrap">
          <Kbd>Esc</Kbd>
          Close
        </span>
        {current && (
          <span className="ms-auto flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap">
            <Kbd>↵</Kbd>
            <span className="truncate">
              {VERBS[current.type]}{" "}
              {current.type === "ask" ? "the copilot" : current.label}
            </span>
          </span>
        )}
      </div>
    </dialog>
  );
}
