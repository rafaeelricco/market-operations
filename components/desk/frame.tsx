/*
Shared Desk presentation for titled frames, status and signed changes.
*/

export { Frame, statusMarks, StatusMark, MarketStatusMark, Delta }

import { useId, type ReactNode } from "react"
import { AlertCircle, AlertTriangle, CheckCircle } from "@ui/icons"
import { toneOf, type Tone } from "@domain/format"
import type { Status } from "@domain/ids"
import { STATUS_LABEL, type MarketStatus } from "@domain/market-status"
import { cn } from "@ui/utils"

function Frame({
  title,
  icon,
  tools,
  toolsClassName,
  flush = false,
  className,
  children,
}: {
  title: ReactNode
  icon?: ReactNode
  tools?: ReactNode
  toolsClassName?: string
  flush?: boolean
  className?: string
  children: ReactNode
}) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className={cn("flex min-w-0 flex-col rounded-frame bg-surface-2 shadow-ring", className)}>
      <header className="flex min-h-11 flex-wrap items-center gap-2 py-2 pr-1 pl-4 has-[button.size-8]:py-1.5">
        <h2 id={titleId} tabIndex={-1} className="flex min-h-7 min-w-0 items-center gap-2 rounded-chip leading-tight font-medium [&_svg]:text-ink-2">
          {icon}
          {title}
        </h2>
        {tools && <div className={cn("ml-auto flex max-w-full flex-wrap items-center justify-end gap-1", toolsClassName)}>{tools}</div>}
      </header>
      <div className={cn("@container mx-1 mb-1 min-w-0 flex-1 rounded-inset bg-surface shadow-ring", flush ? "p-1" : "p-4")}>{children}</div>
    </section>
  )
}

const statusMarks: Record<Status, { Icon: typeof CheckCircle; color: string }> = {
  on_track: { Icon: CheckCircle, color: "text-positive" },
  at_risk: { Icon: AlertTriangle, color: "text-warning" },
  off_track: { Icon: AlertCircle, color: "text-negative" },
}

function StatusMark({ status }: { status: Status }) {
  const { Icon, color } = statusMarks[status]
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-ink-2">
      <Icon size={14} aria-hidden className={color} />
      {STATUS_LABEL[status]}
    </span>
  )
}

function MarketStatusMark({ status }: { status: MarketStatus }) {
  switch (status.type) {
    case "snapshot":
      return <StatusMark status={status.status} />
    case "plan":
      return status.met ?
          <span className="inline-flex items-center gap-1 text-ink-2">
            <CheckCircle size={14} aria-hidden className="text-positive" />
            Met
          </span>
        : <span className="inline-flex items-center gap-1 text-ink-2">
            <AlertTriangle size={14} aria-hidden className="text-warning" />
            Below
          </span>
    default:
      return status satisfies never
  }
}

const toneColors: Record<Tone, string> = {
  positive: "text-positive",
  negative: "text-negative",
  neutral: "text-muted",
}

function Delta({ value, format }: { value: number; format: (value: number) => string }) {
  return <span className={cn("tabular-nums", toneColors[toneOf(value)])}>{format(value)}</span>
}
