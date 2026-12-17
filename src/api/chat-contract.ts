/*
The request and event schemas shared by the chat route and its streaming client.
Citation fields stay optional until the client resolves them against the catalog.
*/

export { type ChatRequest, type Citation, type DoneEvent, type ChatEvent, chatRequest, doneEvent, chatEvent }

import { z } from "zod"

const chatRequest = z.object({ question: z.string().trim().min(1) })

const citation = z.object({
  marketId: z.string().optional(),
  regionId: z.string().optional(),
  productId: z.string().optional(),
  period: z.string().optional(),
  label: z.string().optional(),
})

const doneEvent = z.object({
  type: z.literal("done"),
  kind: z.enum(["normal", "low_confidence", "abstain", "error"]),
  citations: z.array(citation),
  confidence: z.enum(["high", "medium", "low"]),
})

const chatEvent = z.discriminatedUnion("type", [z.object({ type: z.literal("token"), value: z.string() }), doneEvent, z.object({ type: z.literal("error"), message: z.string() })])

type ChatRequest = z.input<typeof chatRequest>
type Citation = z.infer<typeof citation>
type DoneEvent = z.infer<typeof doneEvent>
type ChatEvent = z.infer<typeof chatEvent>
