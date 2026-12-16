/*
A segmented control with a single tab stop.
Arrow keys, Home and End move focus. Activating a button requests a selection change through `onChange`.
*/

"use client";

export { Toggle, rovingIndex };

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@ui/utils";

type ToggleProps<T extends string | number> = {
  label: string;
  value: T;
  values: readonly T[];
  onChange: (value: T) => void;
  icon?: (value: T) => ReactNode;
  labelOf?: (value: T) => string;
  iconOnly?: boolean;
  className?: string;
};

const rovingIndex = (
  key: string,
  index: number,
  count: number,
): number | null => {
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return (index + 1) % count;
    case "ArrowLeft":
    case "ArrowUp":
      return (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
};

function Toggle<T extends string | number>({
  label,
  value,
  values,
  onChange,
  icon,
  labelOf = String,
  iconOnly = false,
  className,
}: ToggleProps<T>) {
  const group = useRef<HTMLDivElement>(null);
  const current = values.indexOf(value);

  function focusFor(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = rovingIndex(event.key, index, values.length);
    if (next === null) return;
    event.preventDefault();
    group.current
      ?.querySelectorAll<HTMLButtonElement>(":scope > button")
      [next]?.focus();
  }

  return (
    <div
      ref={group}
      role="group"
      aria-label={label}
      className={cn(
        "relative isolate inline-grid flex-none auto-cols-fr grid-flow-col rounded-control bg-recessed p-0.5",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-y-0.5 left-0.5 -z-10 rounded-chip bg-surface shadow-raised",
          "desk-indicator transition-transform duration-160 ease-desk motion-reduce:transition-none",
          current === -1 && "hidden",
        )}
        style={{
          width: `calc((100% - 4px) / ${values.length})`,
          transform: `translateX(${current * 100}%)`,
        }}
      />
      {values.map((v, i) => {
        const text = labelOf(v);
        const pressed = v === value;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={pressed}
            aria-label={iconOnly ? text : undefined}
            data-tip={iconOnly ? text : undefined}
            tabIndex={pressed || (current === -1 && i === 0) ? 0 : -1}
            onKeyDown={(event) => focusFor(event, i)}
            onClick={() => onChange(v)}
            className={cn(
              "inline-flex items-center justify-center gap-2 rounded-chip px-3 font-medium whitespace-nowrap transition-colors focus-visible:outline-offset-0",
              iconOnly || icon ? "h-7" : "h-6 text-xs",
              pressed ? "text-ink" : "text-muted hover:text-ink",
            )}
          >
            {icon?.(v)}
            {!iconOnly && <WeightShift text={text} pressed={pressed} />}
          </button>
        );
      })}
    </div>
  );
}

function WeightShift({ text, pressed }: { text: string; pressed: boolean }) {
  return (
    <span className="inline-grid">
      <span
        aria-hidden="true"
        className="invisible col-start-1 row-start-1 font-semibold"
      >
        {text}
      </span>
      <span
        className={cn(
          "col-start-1 row-start-1",
          pressed ? "font-semibold" : "font-medium",
        )}
      >
        {text}
      </span>
    </span>
  );
}
