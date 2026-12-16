/*
A native select with Desk styling and an optional leading icon.
The browser owns focus, keyboard navigation and the option picker.
*/

export { NativeSelect, NativeSelectOptGroup, NativeSelectOption };

import * as React from "react";
import { cn } from "@ui/utils";
import { ChevronDown } from "@ui/icons";

function NativeSelect({
  className,
  size = "default",
  icon,
  ...props
}: Omit<React.ComponentProps<"select">, "size"> & {
  size?: "sm" | "default";
  icon?: React.ReactNode;
}) {
  return (
    <div
      className="group/native-select relative w-fit flex-none has-[select:disabled]:opacity-50"
      data-slot="native-select-wrapper"
    >
      {icon && (
        <span
          aria-hidden="true"
          data-slot="native-select-leading"
          className="pointer-events-none absolute top-1/2 left-3 flex -translate-y-1/2 text-ink-2 [&_svg]:size-4"
        >
          {icon}
        </span>
      )}
      <select
        data-slot="native-select"
        data-size={size}
        className={cn(
          "h-8 w-full min-w-0 cursor-pointer appearance-none truncate rounded-control bg-surface pr-8 pl-3 font-medium text-ink inset-ring inset-ring-line-strong transition-colors hover:bg-surface-2 disabled:cursor-not-allowed data-[size=sm]:h-7",
          icon && "pl-9",
          "aria-invalid:inset-ring-destructive",
          className,
        )}
        {...props}
      />
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-muted select-none"
        aria-hidden="true"
        data-slot="native-select-icon"
      />
    </div>
  );
}

function NativeSelectOption({
  className,
  ...props
}: React.ComponentProps<"option">) {
  return (
    <option
      data-slot="native-select-option"
      className={cn("bg-[Canvas] text-[CanvasText]", className)}
      {...props}
    />
  );
}

function NativeSelectOptGroup({
  className,
  ...props
}: React.ComponentProps<"optgroup">) {
  return (
    <optgroup
      data-slot="native-select-optgroup"
      className={cn("bg-[Canvas] text-[CanvasText]", className)}
      {...props}
    />
  );
}
