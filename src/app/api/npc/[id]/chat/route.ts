import { NextRequest } from "next/server";
import { NPCS } from "@/lib/npcs";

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

  // TODO: Call OpenAI API with NPC personality + shared memories
  // const openai = new OpenAI();
  // const response = await openai.chat.completions.create({ ... });

  return Response.json({
    response: "TODO: OpenAI NPC response",
    emotionalState: npc.emotionalState,
    newMemories: [],
  });
}
