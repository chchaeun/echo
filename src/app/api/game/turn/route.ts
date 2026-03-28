import { NextRequest } from "next/server";
import { getSession, updateSession } from "@/lib/session-store";
import { SCENES } from "@/lib/story-graph";
import { NPCS } from "@/lib/npcs";

export async function POST(request: NextRequest) {
  const { sessionId, playerChoice } = await request.json();

  const session = getSession(sessionId);
  if (!session) {
    return Response.json({ error: "Session not found" }, { status: 404 });
  }

  const scene = SCENES[session.currentScene];
  if (!scene) {
    return Response.json({ error: "Invalid scene" }, { status: 400 });
  }

  session.turnCount++;

  // TODO: Implement Game Engine agent logic
  // - Route to correct NPC based on scene + player choice
  // - Call OpenAI for NPC response
  // - Update shared memories
  // - Determine scene transition

  updateSession(session);

  return Response.json({
    npcResponse: "TODO: Game engine response",
    choices: [],
    sceneUpdate: session.currentScene,
    memoryUpdates: [],
  });
}
