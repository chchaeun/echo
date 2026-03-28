import { NextRequest } from "next/server";
import { NPCS } from "@/lib/npcs";

export async function POST(request: NextRequest) {
  const { name, personality, backstory } = await request.json();

  // For the hackathon, NPCs are pre-defined
  // This endpoint allows creating custom NPCs if needed
  const npcId = name.toLowerCase().replace(/\s+/g, "_");

  return Response.json({
    npcId,
    name,
    emotionalState: { mood: "neutral", intensity: 0.5 },
  });
}
