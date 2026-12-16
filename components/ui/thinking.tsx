/*
A visual placeholder while the copilot prepares its first token.
The panel owns live announcements for the conversation.
*/

export { Thinking };

import { cn } from "@ui/utils";

function Thinking({
  label = "Reading sales records",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "whitespace-nowrap text-muted animate-pulse motion-reduce:animate-none",
        className,
      )}
    >
      {label}…
    </span>
  );
}
