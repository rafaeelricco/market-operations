/*
Keycap labels and keyboard modifiers. Chart navigation leaves modified keys to the browser and assistive tools.
The shortcut falls back to the physical K key when the layout or modifier changes the character.
*/

export { Kbd, hasModifier, isCommandShortcut }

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
type ShortcutKey = Modifiers & Pick<KeyboardEvent, "key" | "code">

const hasModifier = (event: Modifiers): boolean => event.altKey || event.ctrlKey || event.metaKey || event.shiftKey

const isCommandShortcut = (event: ShortcutKey): boolean => {
  if (event.shiftKey || !(event.metaKey || event.ctrlKey)) return false
  const typed = /^[a-z0-9]$/i.test(event.key) && !event.altKey ? event.key.toLowerCase() : ""
  return typed ? typed === "k" : event.code === "KeyK"
}
