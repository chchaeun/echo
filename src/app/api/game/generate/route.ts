import { NextRequest } from "next/server";
import { createSession, updateSession } from "@/lib/session-store";
import { generateGame } from "@/lib/generator";

export const maxDuration = 90;

export async function POST(request: NextRequest) {
  const { concept, demoMode } = await request.json();

  if (!concept || typeof concept !== "string" || concept.trim().length < 10) {
    return Response.json(
      { error: "Concept must be at least 10 characters" },
      { status: 400 }
    );
  }

  const sessionId = crypto.randomUUID();
  const session = createSession(sessionId);
  session.concept = concept.trim();
  session.demoMode = !!demoMode;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const generator = generateGame(concept.trim(), session);

        for await (const event of generator) {
          updateSession(session);
          const data = `data: ${JSON.stringify(event)}\n\n`;
          controller.enqueue(encoder.encode(data));

          // After 'ready' event, we can keep streaming image progress
          // but the frontend can already start the game
        }
      } catch (err) {
        console.error("Generation pipeline error:", err);
        const errorEvent = {
          type: "error",
          message: err instanceof Error ? err.message : "Generation failed",
        };
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(errorEvent)}\n\n`)
        );
      } finally {
        updateSession(session);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Session-Id": sessionId,
    },
  });
}
