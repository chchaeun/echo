import { createSession } from "@/lib/session-store";
import { SCENES, INITIAL_SCENE } from "@/lib/story-graph";
import { NPCS } from "@/lib/npcs";

export async function POST() {
  const sessionId = crypto.randomUUID();
  const session = createSession(sessionId);
  const scene = SCENES[INITIAL_SCENE];

  return Response.json({
    sessionId,
    currentScene: scene,
    availableNpcs: scene.availableNpcs.map((id) => NPCS[id]),
    openingText:
      "Officer, welcome to ISS Meridian bridge. Emergency protocol ECHO-7 activated at 0247 hours.",
  });
}
