import { NextRequest } from "next/server";
import { NPCS } from "@/lib/npcs";
import { buildNpcSystemPrompt, streamNpcResponse } from "@/lib/openai";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { message, sceneContext, sharedMemories } = await request.json();

  const npc = NPCS[id];
  if (!npc) {
    return Response.json({ error: "NPC not found" }, { status: 404 });
  }

  const systemPrompt = buildNpcSystemPrompt(
    npc,
    sceneContext || "General conversation",
    sharedMemories || []
  );

  const stream = await streamNpcResponse(systemPrompt, [
    { role: "user", content: message },
  ]);

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
