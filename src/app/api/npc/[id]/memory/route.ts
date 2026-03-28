import { NextRequest } from "next/server";
import { getSession } from "@/lib/session-store";
import { getMemoriesForNPC } from "@/lib/memory";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const sessionId = request.nextUrl.searchParams.get("sessionId");

  if (!sessionId) {
    return Response.json(
      { error: "sessionId query param required" },
      { status: 400 }
    );
  }

  const session = getSession(sessionId);
  if (!session) {
    return Response.json({ error: "Session not found" }, { status: 404 });
  }

  const memories = getMemoriesForNPC(session, id);

  return Response.json({
    memories: memories.map((m) => ({
      content: m.content,
      turn: m.turnNumber,
      timestamp: m.timestamp,
      tags: m.tags,
    })),
  });
}
