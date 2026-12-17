/*
The telemetry endpoint accepts one browser signal per request and writes it to the runtime log.

    POST
        |-- 1. request.json --> the beacon body, or HTTP 400 for invalid JSON
        |-- 2. signal       --> a strict Web Vital or render error, or HTTP 400
        +--> 3. console.info --> one JSON line holding only the parsed fields

A valid signal returns HTTP 204. The raw body, headers and URL never reach the log.
*/

export { POST }

import { signal } from "@api/telemetry-contract"

async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch((error: unknown) => {
    if (error instanceof SyntaxError) return null
    throw error
  })
  const parsed = signal.safeParse(body)
  if (!parsed.success) return new Response(null, { status: 400 })
  console.info(JSON.stringify({ source: "market-ops", ...parsed.data }))
  return new Response(null, { status: 204 })
}
