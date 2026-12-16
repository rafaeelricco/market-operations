import { z } from "zod";

export const chatRequest = z.object({ question: z.string().trim().min(1) });

const citation = z.object({
  marketId: z.string().optional(),
  regionId: z.string().optional(),
  productId: z.string().optional(),
  period: z.string().optional(),
  label: z.string().optional(),
});

export const chatEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("token"), value: z.string() }),
  z.object({
    type: z.literal("done"),
    kind: z.enum(["normal", "low_confidence", "abstain", "error"]),
    citations: z.array(citation),
    confidence: z.enum(["high", "medium", "low"]),
  }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);

export type ChatEvent = z.infer<typeof chatEvent>;
