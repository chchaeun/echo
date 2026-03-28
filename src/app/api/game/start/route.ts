import { NextRequest } from "next/server";
import { createSession, getSession } from "@/lib/session-store";
import { getOpeningNarration } from "@/lib/game-engine";

export async function POST(request: NextRequest) {
  let body: { session_id?: string } = {};
  try {
    body = await request.json();
  } catch {
    // Empty body — v1 mode
  }

  let session;
  let sessionId: string;

  if (body.session_id) {
    // V2 mode: load generated game from session
    session = getSession(body.session_id);
    if (!session) {
      return Response.json({ error: "Session not found" }, { status: 404 });
    }
    if (!session.isV2) {
      return Response.json({ error: "Not a v2 session" }, { status: 400 });
    }
    sessionId = body.session_id;
    // Reset gameplay state for fresh start (but keep generated content)
    session.turnCount = 0;
    session.conversationHistory = [];
    session.sharedMemories = [];
    session.endingPath = null;
    session.currentScene = session.generatedScenes?.[0]?.id || "scene-1";
  } else {
    // V1 mode: create new session with hardcoded ECHO game
    sessionId = crypto.randomUUID();
    session = createSession(sessionId);
  }

  try {
    const stream = await getOpeningNarration(session);

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Session-Id": sessionId,
      },
    });
  } catch (err) {
    console.error("Opening narration error:", err);
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to start game" },
      { status: 500 }
    );
  }
}
