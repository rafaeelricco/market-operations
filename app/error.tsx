/*
Recover the current route through Next.js while the root layout remains available.
*/

"use client";

export { PageError as default };

import { Recovery } from "@/components/recovery";

function PageError({ retry }: { error: unknown; retry(): void }) {
  return <Recovery boundary="page" retry={retry} />;
}
