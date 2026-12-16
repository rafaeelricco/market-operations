/*
The side panel switches between Attention and the Desk's copilot conversation.
Selecting a market opens its latest all-product view. Explain starts a question in the copilot tab.
Keep an existing thread mounted across tabs so a reader's scroll position survives the switch.
*/

"use client";

export { type PanelTab, Panel };

import { ScrollArea } from "@ui/scroll-area";
import { useRef, useState } from "react";
import { Attention } from "@desk/attention";
import { Conversation } from "@desk/conversation";
import type { Copilot } from "@desk/use-copilot";
import { useView } from "@desk/use-view";
import type { AlertRule } from "@domain/alerts";
import type { Catalog, MarketSnapshot } from "@domain/catalog";
import { isBusy } from "@domain/chat";
import { LATEST_PERIOD } from "@domain/ids";
import type { InspectRecord } from "@desk/surface";
import { ChatPlus, SidebarRight } from "@ui/icons";
import { Toggle } from "@ui/toggle";

const TABS = ["attention", "copilot"] as const;
type PanelTab = (typeof TABS)[number];
const tabLabel = (tab: PanelTab): string =>
  tab === "attention" ? "Attention" : "Copilot";

const iconButton =
  "inline-grid size-8 pointer-coarse:size-11 flex-none place-items-center rounded-control text-ink-2 transition-colors hover:bg-hover hover:text-ink";

function Panel({
  catalog,
  snapshots,
  alerts,
  copilot,
  tab,
  floating = false,
  onTabChange,
  onClose,
  onInspect,
  onOpenAlerts,
}: {
  catalog: Catalog;
  snapshots: MarketSnapshot[];
  alerts: AlertRule[];
  copilot: Copilot;
  tab: PanelTab;
  floating?: boolean;
  onTabChange(tab: PanelTab): void;
  onClose(): void;
  onInspect: InspectRecord;
  onOpenAlerts(): void;
}) {
  const { view, update } = useView();
  const panel = useRef<HTMLElement>(null);
  const [draft, setDraft] = useState("");
  const hasConversation =
    isBusy(copilot.state) || copilot.state.history.length > 0;
  const ask = (question: string) => {
    // Explain and starter buttons disappear while the answer streams.
    if (!(document.activeElement instanceof HTMLTextAreaElement)) {
      panel.current?.focus({ preventScroll: true });
    }
    onTabChange("copilot");
    copilot.ask(question);
  };
  return (
    <aside
      ref={panel}
      tabIndex={-1}
      aria-label="Attention and copilot"
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-frame bg-surface shadow-raised focus-visible:-outline-offset-2"
    >
      <header className="flex h-14 flex-none items-center gap-1 border-b px-3">
        <Toggle
          label="Panel view"
          values={TABS}
          value={tab}
          onChange={onTabChange}
          labelOf={tabLabel}
          className="mr-auto pointer-coarse:[&_button]:min-h-11"
        />
        {tab === "copilot" && hasConversation && (
          <button
            type="button"
            aria-label="New conversation"
            data-tip="New conversation"
            onClick={() => {
              panel.current?.focus({ preventScroll: true });
              setDraft("");
              copilot.reset();
            }}
            className={iconButton}
          >
            <ChatPlus size={16} aria-hidden />
          </button>
        )}
        <button
          type="button"
          aria-label="Hide panel"
          data-tip="Hide panel"
          onClick={onClose}
          className={iconButton}
        >
          <SidebarRight size={16} aria-hidden />
        </button>
      </header>
      {tab === "attention" && (
        <ScrollArea
          className="flex-1"
          contentClassName="p-4"
          viewportProps={{ "aria-label": "Markets needing attention" }}
        >
          <Attention
            catalog={catalog}
            snapshots={snapshots}
            alerts={alerts}
            view={view}
            onSelect={(market) => {
              update({
                place: { type: "market", id: market.id },
                product: null,
                period: LATEST_PERIOD,
                evidence: false,
              });
              if (floating) onClose();
            }}
            onExplain={ask}
            onInspect={onInspect}
            onOpenAlerts={onOpenAlerts}
          />
        </ScrollArea>
      )}
      {(tab === "copilot" || hasConversation) && (
        <Conversation
          hidden={tab !== "copilot"}
          catalog={catalog}
          copilot={copilot}
          view={view}
          draft={draft}
          setDraft={setDraft}
          onAsk={ask}
          onInspect={onInspect}
        />
      )}
    </aside>
  );
}
