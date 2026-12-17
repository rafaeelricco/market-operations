/*
The fallback for a failed page or root layout gives keyboard users a way to retry the current view.
It works independently of the Desk and its routing context.
Each mounted fallback reports its boundary once. Of the thrown value only a short string `digest` is read.
The message, stack and any other field stay out of the report and the page.
*/

export { Recovery }

import { useEffect, useRef } from "react"
import { z } from "zod"
import { reportBoundary, type Boundary } from "@/components/web-vitals"
import { digest } from "@api/telemetry-contract"

const thrown = z.object({ digest })

function digestOf(error: unknown): string | undefined {
  const parsed = thrown.safeParse(error)
  return parsed.success ? parsed.data.digest : undefined
}

function Recovery({ boundary, error, retry }: { boundary: Boundary; error: unknown; retry(): void }) {
  const title = useRef<HTMLHeadingElement>(null)
  const reported = useRef(false)
  const errorDigest = digestOf(error)

  useEffect(() => {
    title.current?.focus()
    if (reported.current) return
    reported.current = true
    reportBoundary(boundary, errorDigest)
  }, [boundary, errorDigest])

  return (
    <main className="grid min-h-dvh place-items-center bg-canvas p-4 text-ink">
      <div className="w-full max-w-md rounded-frame bg-surface p-6 shadow-ring">
        <p className="mb-3 text-sm font-medium text-ink-2">Market Operations</p>
        <h1 tabIndex={-1} ref={title} className="w-fit rounded-chip font-display text-2xl font-medium">
          We couldn’t load {boundary === "root" ? "the workspace" : "this view"}
        </h1>
        <p className="mt-2 text-sm text-ink-2" role="alert">
          Try again to reload the current selection. If the problem continues, refresh the page.
        </p>
        <button type="button" onClick={() => retry()} className="mt-5 min-h-11 rounded-control bg-action px-4 text-sm font-medium text-white hover:bg-graphite">
          Try again
        </button>
      </div>
    </main>
  )
}
