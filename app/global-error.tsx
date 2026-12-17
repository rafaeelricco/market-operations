/*
Replace a failed root layout with a standalone document and a retry action.
*/

"use client"

export { GlobalError as default }

import { Recovery } from "@/components/recovery"
import "@/app/globals.css"

function GlobalError({ error, retry }: { error: unknown; retry(): void }) {
  return (
    <html lang="en">
      <head>
        <title>Workspace unavailable · Market Operations</title>
      </head>
      <body>
        <Recovery boundary="root" error={error} retry={retry} />
      </body>
    </html>
  )
}
