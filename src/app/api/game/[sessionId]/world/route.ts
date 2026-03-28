import { NextRequest } from "next/server";
import { getSession } from "@/lib/session-store";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await params;

  const session = getSession(sessionId);
  if (!session) {
    return Response.json({ error: "Session not found" }, { status: 404 });
  }

  if (!session.isV2 || !session.generatedWorld) {
    return Response.json({ error: "Not a v2 session" }, { status: 400 });
  }

  // Return redacted world data (no spoilers)
  const redactedNpcs = session.generatedNpcs?.map((npc) => ({
    id: npc.id,
    name: npc.name,
    role: npc.role,
    visual_description: npc.visual_description,
    scene_background: npc.scene_background,
    // Exclude: secret_directive, is_culprit, is_accomplice, apparent_motive
  }));

  return Response.json({
    world: session.generatedWorld,
    npcs: redactedNpcs,
    scenes: session.generatedScenes?.map((s) => ({
      id: s.id,
      title: s.title,
      description: s.description,
      available_npcs: s.available_npcs,
      background_npc: s.background_npc,
    })),
    theme_colors: session.generatedWorld.theme_colors,
  });
}
