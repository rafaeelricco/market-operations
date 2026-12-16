/*
A two-state icon button with a stable accessible name and its state in `aria-pressed`.
*/

"use client";

export { IconSwap };

import type { ReactNode } from "react";
import { cn } from "@ui/utils";

function IconSwap({
  label,
  returnLabel,
  pressed,
  onPressedChange,
  off,
  on,
  className,
}: {
  label: string;
  returnLabel: string;
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
  off: ReactNode;
  on: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      data-tip={pressed ? returnLabel : label}
      onClick={() => onPressedChange(!pressed)}
      className={cn(
        "inline-grid size-8 flex-none place-items-center rounded-control text-ink-2 transition-colors hover:bg-hover hover:text-ink",
        className,
      )}
    >
      <Face shown={!pressed}>{off}</Face>
      <Face shown={pressed}>{on}</Face>
    </button>
  );
}

function Face({ shown, children }: { shown: boolean; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "desk-indicator col-start-1 row-start-1 flex transition-[opacity,scale] ease-desk motion-reduce:transition-none",
        shown
          ? "scale-100 opacity-100 duration-200"
          : "scale-60 opacity-0 duration-100",
      )}
    >
      {children}
    </span>
  );
}
