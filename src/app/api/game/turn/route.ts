import { NextRequest } from "next/server";
import { getSession } from "@/lib/session-store";
import { SCENES } from "@/lib/story-graph";
import { processGameTurn, processDeduction } from "@/lib/game-engine";

export async function POST(request: NextRequest) {
  const { sessionId, playerChoice, isDeduction, deductionText } =
    await request.json();

  const session = getSession(sessionId);
  if (!session) {
    return Response.json({ error: "Session not found" }, { status: 404 });
  }

  // For v2, validate scene from generated scenes
  if (session.isV2) {
    const scene = session.generatedScenes?.find(
      (s) => s.id === session.currentScene
    );
    if (!scene) {
      return Response.json({ error: "Invalid scene" }, { status: 400 });
    }

    // Handle deduction submission
    if (isDeduction && deductionText) {
      const scoring = await processDeduction(session, deductionText);
      return Response.json({
        type: "deduction_result",
        data: scoring,
        sessionId,
      });
    }

    // Normal game turn
    const stream = await processGameTurn(session, playerChoice);
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  }

  // V1 path
  const scene = SCENES[session.currentScene];
  if (!scene) {
    return Response.json({ error: "Invalid scene" }, { status: 400 });
  }

  if (isDeduction && deductionText) {
    const scoring = await processDeduction(session, deductionText);
    return Response.json({
      type: "deduction_result",
      data: scoring,
      sessionId,
    });
  }

  const stream = await processGameTurn(session, playerChoice);

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
