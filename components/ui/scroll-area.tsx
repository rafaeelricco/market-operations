"use client";

export { ScrollArea, ScrollBar, revealColumn };

import { ScrollArea as Base } from "@base-ui/react/scroll-area";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@ui/utils";

// Only move this viewport. A table can sit far below the visible part of the board.
function revealColumn(viewport: HTMLElement, cell: HTMLElement, inset = 4) {
  const pinned = cell.closest("tr")?.cells[0];
  if (
    !pinned ||
    pinned.contains(cell) ||
    viewport.scrollWidth <= viewport.clientWidth
  )
    return;
  const bounds = viewport.getBoundingClientRect();
  const rect = cell.getBoundingClientRect();
  const left = pinned.getBoundingClientRect().right + 4;
  const right = bounds.left + viewport.clientWidth - inset;
  if (rect.left < left) viewport.scrollLeft += rect.left - left;
  else if (rect.right > right) viewport.scrollLeft += rect.right - right;
}

function ScrollArea({
  children,
  className,
  contentClassName,
  viewportClassName,
  viewportProps,
  orientation = "vertical",
}: {
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  viewportClassName?: string;
  viewportProps?: Omit<
    ComponentProps<typeof Base.Viewport>,
    "children" | "className"
  >;
  orientation?: "vertical" | "horizontal" | "both";
}) {
  const table = orientation !== "vertical";
  return (
    <Base.Root
      data-slot="scroll-area"
      className={cn(
        "relative isolate flex min-h-0 min-w-0 flex-col",
        className,
      )}
    >
      <Base.Viewport
        data-slot="scroll-area-viewport"
        style={{ overflow: "auto" }}
        className={cn(
          "min-h-0 min-w-0 flex-auto rounded-[inherit] focus-visible:-outline-offset-2",
          table ? "scroll-columns overscroll-x-contain" : "overscroll-contain",
          viewportClassName,
        )}
        onFocus={
          table
            ? (event) => {
                if (event.target.matches(":focus-visible"))
                  revealColumn(event.currentTarget, event.target);
              }
            : undefined
        }
        {...viewportProps}
      >
        <Base.Content
          style={table ? undefined : { minWidth: 0 }}
          className={contentClassName}
        >
          {children}
        </Base.Content>
      </Base.Viewport>
      {orientation !== "horizontal" && <ScrollBar />}
      {table && <ScrollBar orientation="horizontal" />}
      {orientation === "both" && <Base.Corner />}
    </Base.Root>
  );
}

function ScrollBar({
  orientation = "vertical",
}: {
  orientation?: "horizontal" | "vertical";
}) {
  return (
    <Base.Scrollbar
      data-slot="scroll-area-scrollbar"
      orientation={orientation}
      className={cn(
        "z-30 hidden p-0.5 pointer-fine:flex",
        orientation === "vertical" ? "w-2.5 flex-col" : "h-2.5",
      )}
    >
      <Base.Thumb
        data-slot="scroll-area-thumb"
        className="relative rounded-full"
      />
    </Base.Scrollbar>
  );
}
