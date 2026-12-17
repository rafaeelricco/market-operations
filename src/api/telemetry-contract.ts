/*
The signal schema shared by the browser reporter and the telemetry route.
Strict objects reject every field beyond a named metric, a finite value, a boundary name and a short digest.
*/

export { type Signal, signal, digest }

import { z } from "zod"

const digest = z.string().max(64)

const signal = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("vital"), name: z.enum(["LCP", "INP", "CLS", "FCP", "TTFB"]), value: z.number() }),
  z.strictObject({ type: z.literal("render_error"), boundary: z.enum(["page", "root"]), digest: digest.optional() }),
])

type Signal = z.infer<typeof signal>
