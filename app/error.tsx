/*
Recover the current route through Next.js while the root layout remains available.
*/

"use client"

export { PageError as default }

import { Recovery } from "@/components/recovery"

function PageError({ error, retry }: { error: unknown; retry(): void }) {
  return <Recovery boundary="page" error={error} retry={retry} />
}
