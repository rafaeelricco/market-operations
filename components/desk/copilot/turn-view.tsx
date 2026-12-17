/*
A copilot turn displays the question with the scope it was asked from, then partial text, an answer or a failure.
Every reply that holds generated text is tagged “AI-generated” beside the Copilot label.
Resolved citations and record rows open the same scope. Unresolved sources keep their number.
Copy is an explicit tab stop so Shift+Tab from the composer reaches the last answer in WebKit.
*/

export { TurnView, turnAnnouncement }

import type { InspectRecord } from "@desk/surface"
import { useState, type ReactNode } from "react"
import { type Catalog, scopeNameOf } from "@domain/catalog"
import { type Answer, type Turn, canRetry, failureMessage } from "@domain/chat"
import { type Evidence, attachCitations, evidenceScope } from "@domain/citations"
import { count, formatPeriodLong } from "@domain/format"
import { LATEST_PERIOD, PERIODS } from "@domain/ids"
import { type Scope, type View, sameScope } from "@domain/view"
import { GlideList } from "@ui/glide-list"
import { AlertTriangle, Check, Copy, Database, InfoCircle, Refresh } from "@ui/icons"
import { useCopy } from "@ui/use-copy"
import { cn } from "@ui/utils"

const textButton = "inline-flex items-center gap-1 rounded-chip font-medium pointer-coarse:min-h-11 text-ink-2 transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"

const coverage = `Records cover ${formatPeriodLong(PERIODS[0])} to ${formatPeriodLong(LATEST_PERIOD)}.`
const stoppedMessage = (text: string): string => (text === "" ? "Stopped before an answer arrived." : "Partial answer. Stopped before sources arrived.")
const availableSources = (evidence: readonly Evidence[]): number => evidence.filter((source) => source.type === "resolved").length

function turnAnnouncement(last: Turn | undefined, catalog: Catalog): string {
  if (!last) return ""
  switch (last.status) {
    case "streaming":
      return `Generating answer. Asked from ${scopeNameOf(last.askedFrom, catalog)}, ${formatPeriodLong(last.askedFrom.period)}.`
    case "stopped":
      return `${stoppedMessage(last.text)} Retry available.`
    case "failed":
      return ""
    case "answered":
      return answerAnnouncement(last.answer)
    default:
      return last satisfies never
  }
}

function answerAnnouncement(answer: Answer): string {
  if (answer.kind === "abstain") return `No answer. ${coverage}`
  const available = availableSources(answer.evidence)
  const sources = available === 0 ? "No sources" : `${count(available)} ${available === 1 ? "source" : "sources"}`
  const ready = `Answer ready with ${answer.confidence} confidence. ${sources} available.`
  if (answer.kind === "normal") return ready
  return `${ready} ${available ? "Check the records or narrow your question." : "Try a different question."}`
}

function TurnView({
  turn,
  askedFrom,
  catalog,
  view,
  busy,
  onRetry,
  onInspect,
}: {
  turn: Turn
  askedFrom: string
  catalog: Catalog
  view: View
  busy: boolean
  onRetry(): void
  onInspect: InspectRecord
}) {
  const retry = (
    <button type="button" disabled={busy} onClick={onRetry} className={textButton}>
      <Refresh size={14} aria-hidden />
      Retry
    </button>
  )
  return (
    <article aria-label={`Answer to: ${turn.question}`} className="mb-5 grid grid-cols-1 gap-3 border-b border-dashed border-line-strong pb-5 last-of-type:mb-1 last-of-type:border-b-0">
      <div className="grid max-w-11/12 grid-cols-1 justify-items-end gap-1 justify-self-end">
        <p className="rounded-inset rounded-br-chip bg-recessed px-3 py-2 wrap-anywhere text-ink">{turn.question}</p>
        <p className="text-right text-xs wrap-anywhere text-muted">Asked from {askedFrom}</p>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-2">
        <Reply turn={turn} catalog={catalog} view={view} retry={retry} onInspect={onInspect} />
      </div>
    </article>
  )
}

function Reply({ turn, catalog, view, retry, onInspect }: { turn: Turn; catalog: Catalog; view: View; retry: ReactNode; onInspect: InspectRecord }) {
  switch (turn.status) {
    case "streaming":
      return (
        <>
          <ReplyHead generated={turn.text !== ""}>
            {turn.text === "" && <span className="ml-auto animate-pulse whitespace-nowrap text-muted motion-reduce:animate-none">Reading sales records…</span>}
          </ReplyHead>
          {turn.text !== "" && <PlainText text={turn.text} mode="streaming" />}
        </>
      )
    case "stopped":
      return (
        <>
          <ReplyHead generated={turn.text !== ""} />
          {turn.text !== "" && <PlainText text={turn.text} mode="partial" />}
          <Note icon={<InfoCircle size={14} aria-hidden className="text-muted" />}>{stoppedMessage(turn.text)}</Note>
          <Actions>{retry}</Actions>
        </>
      )
    case "failed":
      return (
        <>
          <ReplyHead generated={turn.text !== ""} />
          {turn.text !== "" && <PlainText text={turn.text} mode="partial" />}
          <p role="alert" className="flex items-start gap-2 rounded-control bg-negative-bg px-3 py-2 text-xs text-negative">
            <AlertTriangle size={14} aria-hidden className="mt-0.5 flex-none" />
            {failureMessage(turn.failure)} Your question is kept.
          </p>
          {canRetry(turn.failure) && <Actions>{retry}</Actions>}
        </>
      )
    case "answered":
      return <Answered text={turn.text} answer={turn.answer} catalog={catalog} view={view} retry={retry} onInspect={onInspect} />
    default:
      return turn satisfies never
  }
}

function Answered({ text, answer, catalog, view, retry, onInspect }: { text: string; answer: Answer; catalog: Catalog; view: View; retry: ReactNode; onInspect: InspectRecord }) {
  switch (answer.kind) {
    case "abstain":
      return (
        <>
          <ReplyHead generated>
            <span className="ml-auto">No answer</span>
          </ReplyHead>
          <PlainText text={text} />
          <Note icon={<InfoCircle size={14} aria-hidden className="text-muted" />}>Outside the data. {coverage}</Note>
          <Actions>
            <CopyButton text={text} />
          </Actions>
        </>
      )
    case "normal":
    case "low_confidence":
      return (
        <>
          <ReplyHead generated scope={evidenceScope(answer.evidence, catalog)}>
            <Confidence level={answer.confidence} />
          </ReplyHead>
          <CitedText text={text} evidence={answer.evidence} catalog={catalog} view={view} onInspect={onInspect} />
          {answer.kind === "low_confidence" && availableSources(answer.evidence) > 0 && (
            <Note icon={<AlertTriangle size={14} aria-hidden className="text-warning" />}>Check the sales records below or narrow the question to one market or month.</Note>
          )}
          {answer.evidence.length === 0 ?
            <p className="text-xs text-muted">No cited data</p>
          : <Records evidence={answer.evidence} view={view} onInspect={onInspect} />}
          <Actions>
            {answer.kind === "low_confidence" && retry}
            <CopyButton text={text} />
          </Actions>
        </>
      )
    default:
      return answer satisfies never
  }
}

function ReplyHead({ generated, scope, children }: { generated: boolean; scope?: string; children?: ReactNode }) {
  return (
    <header className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      <span className="flex items-center gap-2 font-medium text-ink-2">
        <span aria-hidden="true" className="grid size-4 flex-none place-items-center rounded-chip bg-action">
          <span className="size-1.5 rounded-xs bg-lime" />
        </span>
        Copilot
      </span>
      {generated && <span className="whitespace-nowrap">AI-generated</span>}
      {children}
      {scope && <span className="basis-full pl-6">{scope}</span>}
    </header>
  )
}

const CONFIDENCE_WORD = { high: "High", medium: "Medium", low: "Low" } as const
const CONFIDENCE_BARS = { high: 3, medium: 2, low: 1 } as const
const BAR_HEIGHTS = ["h-1.5", "h-2", "h-3"] as const

function Confidence({ level }: { level: keyof typeof CONFIDENCE_WORD }) {
  const lit = CONFIDENCE_BARS[level]
  return (
    <span className="ml-auto inline-flex items-center gap-2 whitespace-nowrap text-ink-2">
      <span aria-hidden="true" className="inline-flex h-3 items-end gap-0.5">
        {BAR_HEIGHTS.map((height, i) => (
          <span
            key={height}
            className={cn(
              "w-0.75 rounded-xs",
              height,
              i < lit ?
                level === "low" ?
                  "bg-warning"
                : "bg-ink"
              : "bg-line-strong"
            )}
          />
        ))}
      </span>
      {CONFIDENCE_WORD[level]} confidence
    </span>
  )
}

function PlainText({ text, mode = "complete" }: { text: string; mode?: "streaming" | "partial" | "complete" }) {
  const paragraphs = text.split(/\n{2,}/)
  return (
    <div className={cn("space-y-2.5 text-sm leading-relaxed text-wrap", mode === "partial" ? "text-ink-2" : "text-ink")}>
      {paragraphs.map((paragraph, i) => (
        <p key={i}>
          {paragraph}
          {mode === "streaming" && i === paragraphs.length - 1 && (
            <span aria-hidden="true" className="ml-0.5 inline-block h-3.5 w-1.75 animate-pulse rounded-xs bg-ink align-text-bottom motion-reduce:animate-none" />
          )}
        </p>
      ))}
    </div>
  )
}

const isCurrent = (view: View, scope: Scope): boolean => view.evidence && sameScope(view, scope)

const citeChip = "inline-grid h-4.5 min-w-4.5 place-items-center rounded-chip px-1 text-xs leading-none font-semibold inset-ring inset-ring-line-strong"

function CitedText({ text, evidence, catalog, view, onInspect }: { text: string; evidence: readonly Evidence[]; catalog: Catalog; view: View; onInspect: InspectRecord }) {
  const [open, setOpen] = useState(false)
  const paragraphs = attachCitations(text, evidence, catalog)
  const long = paragraphs.length > 2
  const shown = long && !open ? paragraphs.slice(0, 2) : paragraphs
  return (
    <>
      <div className="space-y-2.5 text-sm leading-relaxed text-ink">
        {shown.map((paragraph, p) => (
          <p key={p}>
            {paragraph.sentences.map((sentence, s) => (
              <span key={s}>
                {sentence.text}
                {sentence.sources.map((source) => (
                  <Cite key={source.index} source={source} view={view} onInspect={onInspect} />
                ))}
                {s < paragraph.sentences.length - 1 ? " " : ""}
              </span>
            ))}
          </p>
        ))}
      </div>
      {long && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cn(textButton, "justify-self-start text-xs")}>
          {open ? "Show less" : `Show the full answer · ${paragraphs.length} paragraphs`}
        </button>
      )}
    </>
  )
}

function Cite({ source, view, onInspect }: { source: Evidence; view: View; onInspect: InspectRecord }) {
  switch (source.type) {
    case "unresolved":
      return (
        <span className={cn(citeChip, "mr-0.5 ml-1 align-middle text-muted")}>
          <span aria-hidden="true">{source.index}</span>
          <span className="sr-only">Source {source.index} unavailable</span>
        </span>
      )
    case "resolved": {
      const current = isCurrent(view, source.scope)
      return (
        <button
          type="button"
          aria-current={current ? "true" : undefined}
          aria-label={`Source ${source.index}, ${source.label}`}
          data-tip={source.label}
          onClick={(event) => onInspect(source.scope, event.currentTarget)}
          className={cn(
            citeChip,
            "mr-0.5 ml-1 align-middle transition-colors pointer-coarse:min-h-7 pointer-coarse:min-w-7",
            current ? "bg-lime text-lime-ink inset-ring-ink" : "bg-surface text-ink hover:bg-selected"
          )}
        >
          {source.index}
        </button>
      )
    }
    default:
      return source satisfies never
  }
}

function Records({ evidence, view, onInspect }: { evidence: readonly Evidence[]; view: View; onInspect: InspectRecord }) {
  return (
    <section aria-label="Sales records" className="rounded-inset bg-surface-2 p-1 shadow-ring">
      <h4 className="flex items-center gap-2 p-2 text-xs font-medium text-ink-2">
        <Database size={14} aria-hidden />
        Sales records
        <span className="ml-auto text-muted">{count(evidence.length)}</span>
      </h4>
      <GlideList className="grid rounded-chip bg-surface p-0.5 shadow-ring">
        {evidence.map((source) => {
          switch (source.type) {
            case "unresolved":
              return (
                <p key={source.index} className="flex items-center gap-2 p-2 text-xs text-muted">
                  <span aria-hidden="true" className={citeChip}>
                    {source.index}
                  </span>
                  Source {source.index} unavailable · {source.label}
                </p>
              )
            case "resolved": {
              const current = isCurrent(view, source.scope)
              return (
                <button
                  key={source.index}
                  type="button"
                  data-glide-item
                  aria-current={current ? "true" : undefined}
                  aria-label={`Open source ${source.index} ${source.label}`}
                  onClick={(event) => onInspect(source.scope, event.currentTarget)}
                  className="flex w-full items-center gap-2 rounded-chip p-2 text-left text-xs font-medium pointer-coarse:min-h-11"
                >
                  <span aria-hidden="true" className={cn(citeChip, current ? "bg-lime text-lime-ink inset-ring-ink" : "bg-surface")}>
                    {source.index}
                  </span>{" "}
                  <span className="min-w-0 truncate">{source.label}</span>
                </button>
              )
            }
            default:
              return source satisfies never
          }
        })}
      </GlideList>
    </section>
  )
}

function Note({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-xs text-ink-2">
      <span className="mt-0.5 flex-none">{icon}</span>
      {children}
    </p>
  )
}

function Actions({ children }: { children: ReactNode }) {
  return <footer className="flex items-center gap-4 text-xs">{children}</footer>
}

const copyLabels = {
  idle: "Copy",
  copying: "Copying…",
  copied: "Copied",
  failed: "Copy failed",
}

function CopyButton({ text }: { text: string }) {
  const { status, copy, reset } = useCopy()
  const Icon = status === "copied" ? Check : Copy
  return (
    <button type="button" tabIndex={0} onClick={() => copy(text)} onBlur={reset} aria-live="polite" className={textButton}>
      <Icon size={14} aria-hidden />
      {copyLabels[status]}
    </button>
  )
}
