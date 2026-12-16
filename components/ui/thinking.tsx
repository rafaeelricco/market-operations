/*
A visual placeholder while the copilot prepares its first token.
The panel owns live announcements for the conversation.
*/

export { Thinking }

import { cn } from "@ui/utils"

function Thinking({ label = "Reading sales records", className }: { label?: string; className?: string }) {
  return <span className={cn("animate-pulse whitespace-nowrap text-muted motion-reduce:animate-none", className)}>{label}…</span>
}
