/*
Keycap labels and a modifier check for controls that leave modified keys to the browser and assistive tools.
*/

export { Kbd, hasModifier }

import type { ReactNode } from "react"
import { cn } from "@ui/utils"

function Kbd({ children, tone = "default", className }: { children: ReactNode; tone?: "default" | "inverse"; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-grid h-5 min-w-5 flex-none place-items-center rounded-chip px-1 font-sans text-xs leading-none font-medium",
        tone === "default" ? "bg-surface text-muted shadow-ring" : "bg-surface/15 text-inherit",
        className
      )}
    >
      {children}
    </kbd>
  )
}

type Modifiers = Pick<KeyboardEvent, "metaKey" | "ctrlKey" | "shiftKey" | "altKey">

const hasModifier = (event: Modifiers): boolean => event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
