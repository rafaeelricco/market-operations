import fixtures from "@/fixtures.json";
import { chatEvent, chatRequest, type ChatEvent } from "@/lib/chat";

const encoder = new TextEncoder();

function encode(event: ChatEvent) {
  return encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
}

export async function POST(request: Request) {
  const input = chatRequest.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return Response.json({ error: "A question is required." }, { status: 400 });
  }

  const question = input.data.question.toLowerCase();
  const fixture = fixtures.fixtures.find(({ keywords }) =>
    keywords.some((keyword) => question.includes(keyword)),
  ) ?? fixtures.default;

  const { text, citations, confidence } = fixture.answer;
  const finalEvent = chatEvent.parse(
    "error" in fixture && fixture.kind === "error"
      ? { type: "error", message: fixture.error }
      : { type: "done", kind: fixture.kind, citations, confidence },
  );
  const tokens = text.matchAll(/\S+\s*/g);

  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const token = tokens.next();
      if (token.done || finalEvent.type === "error") {
        controller.enqueue(encode(finalEvent));
        controller.close();
        return;
      }
      controller.enqueue(encode({ type: "token", value: token.value[0] }));
      await new Promise((resolve) => setTimeout(resolve, 35));
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
