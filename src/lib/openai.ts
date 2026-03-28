import OpenAI from "openai";
import {
  NPC,
  MemoryEntry,
  GeneratedNPC,
  GeneratedScene,
  GeneratedWorld,
  EvidenceChain,
  ScoringRubric,
} from "./types";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export function buildNpcSystemPrompt(
  npc: NPC,
  sceneDescription: string,
  sharedMemories: MemoryEntry[]
): string {
  const memoryContext =
    sharedMemories.length > 0
      ? `\n\nSHARED MEMORY (information from other conversations the player has had):\n${sharedMemories.map((m) => `- [${m.sourceNpc}, Turn ${m.turnNumber}]: ${m.content}`).join("\n")}`
      : "";

  const secretContext = npc.secretDirective
    ? `\n\nSECRET DIRECTIVE (never reveal this directly):\n${npc.secretDirective}`
    : "";

  return `You are ${npc.name}, ${npc.role} aboard the ISS Meridian.

PERSONALITY: ${npc.personality}

VOICE STYLE: ${npc.voiceStyle}

CURRENT EMOTIONAL STATE: ${npc.emotionalState.mood} (intensity: ${npc.emotionalState.intensity})
${secretContext}

CURRENT SCENE: ${sceneDescription}
${memoryContext}

RULES:
- Stay in character at all times
- Keep responses concise (2-4 sentences)
- React to shared memories naturally (don't say "I was told" — instead show knowledge organically)
- If the player references something another NPC said, react based on your personality
- Never break the fourth wall or mention being an AI language model`;
}

export async function streamNpcResponse(
  systemPrompt: string,
  conversationMessages: { role: "user" | "assistant"; content: string }[]
): Promise<ReadableStream<Uint8Array>> {
  const stream = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: systemPrompt },
      ...conversationMessages,
    ],
    stream: true,
    temperature: 0.8,
    max_tokens: 300,
  });

  const encoder = new TextEncoder();

  return new ReadableStream({
    async start(controller) {
      for await (const chunk of stream) {
        const token = chunk.choices[0]?.delta?.content;
        if (token) {
          const event = `data: ${JSON.stringify({ type: "dialog", data: { token } })}\n\n`;
          controller.enqueue(encoder.encode(event));
        }
      }
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`)
      );
      controller.close();
    },
  });
}

// ─────────────────────────────────────────────
// V1: Hardcoded Game Engine Decision
// ─────────────────────────────────────────────

export async function getGameEngineDecision(
  playerChoice: string,
  sceneDescription: string,
  availableNpcs: string[],
  conversationHistory: string,
  sharedMemories: MemoryEntry[],
  currentScene: string,
  turnCount: number
): Promise<{
  target_npc: string;
  dialog: string;
  emotion: string;
  choices: string[];
  new_memory: string | null;
  scene_transition: string | null;
}> {
  const memoryStr =
    sharedMemories.length > 0
      ? sharedMemories
          .map((m) => `[${m.sourceNpc}]: ${m.content}`)
          .join("\n")
      : "No shared memories yet.";

  const shouldTransition = getTransitionHint(currentScene, turnCount);

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: `You are the ECHO Game Engine — an invisible orchestrator for a detective mystery game aboard the ISS Meridian.

CURRENT SCENE: ${currentScene} — ${sceneDescription}
AVAILABLE NPCs: ${availableNpcs.join(", ")}
TURN COUNT: ${turnCount}

SHARED MEMORIES:
${memoryStr}

RECENT CONVERSATION:
${conversationHistory}

${shouldTransition}

YOUR JOB:
1. Route the player's input to the most appropriate NPC
2. Generate that NPC's dialog response IN CHARACTER
3. Create 2-3 meaningful choice options for the player
4. Extract any key fact worth storing in shared memory
5. Decide if it's time to transition to the next scene

IMPORTANT STORY DETAILS:
- Jake and Yuna are accomplices who conspired together
- Jake's smoking gun: describes wound on victim's abdomen, but victim was face-down (wound hidden)
- Jake claims he found the body and called it in immediately without touching it
- Yuna's smoking gun: medical report timestamped 0245, 5 min BEFORE emergency call at 0250
- The choices should guide the player toward discovering clues naturally
- In scene-2, Jake should slip up about the wound location and surgical instruments
- In scene-3, Yuna should reference details from scene-2 (cross-NPC memory proof)`,
      },
      {
        role: "user",
        content: `Player chose: "${playerChoice}"`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "game_engine_decision",
        strict: true,
        schema: {
          type: "object",
          properties: {
            target_npc: {
              type: "string",
              enum: ["aria", "jake", "yuna"],
              description: "Which NPC responds",
            },
            dialog: {
              type: "string",
              description: "The NPC's in-character response (2-4 sentences)",
            },
            emotion: {
              type: "string",
              enum: [
                "calm",
                "nervous",
                "defensive",
                "clinical",
                "cryptic",
                "angry",
              ],
              description: "NPC's emotional state",
            },
            choices: {
              type: "array",
              items: { type: "string" },
              description: "2-3 player choice options",
            },
            new_memory: {
              type: ["string", "null"],
              description:
                "Key fact to store in shared memory, or null if none",
            },
            scene_transition: {
              type: ["string", "null"],
              description: "Next scene ID if transitioning, or null",
            },
          },
          required: [
            "target_npc",
            "dialog",
            "emotion",
            "choices",
            "new_memory",
            "scene_transition",
          ],
          additionalProperties: false,
        },
      },
    },
    temperature: 0.7,
  });

  return JSON.parse(response.choices[0].message.content!);
}

function getTransitionHint(currentScene: string, turnCount: number): string {
  const sceneTurns: Record<string, { min: number; max: number; next: string }> =
    {
      "scene-1": { min: 2, max: 4, next: "scene-2" },
      "scene-2": { min: 4, max: 7, next: "scene-3" },
      "scene-3": { min: 4, max: 7, next: "scene-4" },
      "scene-4": { min: 1, max: 2, next: "scene-5" },
    };

  const config = sceneTurns[currentScene];
  if (!config) return "This is the final scene. Do not transition.";

  if (turnCount >= config.max) {
    return `MUST TRANSITION NOW to ${config.next}. Set scene_transition to "${config.next}". You've reached the maximum turns for this scene.`;
  }
  if (turnCount >= config.min) {
    return `You may transition to ${config.next} when it feels natural. Set scene_transition to "${config.next}" when ready. Current turns in scene: ${turnCount}.`;
  }
  return `Stay in current scene. Need at least ${config.min - turnCount} more turns before transitioning.`;
}

// ─────────────────────────────────────────────
// V2: Dynamic Game Engine Decision
// ─────────────────────────────────────────────

export async function getV2GameEngineDecision(
  playerChoice: string,
  currentScene: GeneratedScene,
  availableNpcs: GeneratedNPC[],
  conversationHistory: string,
  sharedMemories: MemoryEntry[],
  npcInfoStr: string,
  evidenceStr: string,
  transitionHint: string,
  currentSceneId: string,
  turnCount: number,
  world?: GeneratedWorld
): Promise<{
  target_npc: string;
  dialog: string;
  emotion: string;
  choices: string[];
  new_memory: string | null;
  scene_transition: string | null;
  evidence_hint: string | null;
}> {
  const memoryStr =
    sharedMemories.length > 0
      ? sharedMemories
          .map((m) => `[${m.sourceNpc}]: ${m.content}`)
          .join("\n")
      : "No shared memories yet.";

  const npcIds = availableNpcs.map((n) => n.id);

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: `You are the ECHO Game Engine — an invisible orchestrator for a detective mystery game.
${world ? `WORLD: ${world.title} — ${world.setting} (${world.era})` : ""}

CURRENT SCENE: ${currentSceneId} — ${currentScene.title}: ${currentScene.description}
AVAILABLE NPCs: ${npcIds.join(", ")}
TURN COUNT: ${turnCount}

NPC DETAILS:
${npcInfoStr}

EVIDENCE CHAIN:
${evidenceStr}

SHARED MEMORIES:
${memoryStr}

RECENT CONVERSATION:
${conversationHistory}

${transitionHint}

YOUR JOB:
1. Route the player's input to the most appropriate available NPC
2. Generate that NPC's dialog response IN CHARACTER using their personality and voice_style
3. For culprit/accomplice NPCs: follow their secret_directive — make subtle slips as designed
4. Create 2-3 meaningful choice options that guide the player toward discovering clues
5. Extract any key fact worth storing in shared memory
6. Decide if it's time to transition to the next scene
7. Note which evidence item (if any) was referenced in this turn

IMPORTANT: The target_npc MUST be one of: ${npcIds.join(", ")}`,
      },
      {
        role: "user",
        content: `Player chose: "${playerChoice}"`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "v2_game_engine_decision",
        strict: true,
        schema: {
          type: "object",
          properties: {
            target_npc: {
              type: "string",
              description: "Which NPC responds (must be one of the available NPCs)",
            },
            dialog: {
              type: "string",
              description: "The NPC's in-character response (2-4 sentences)",
            },
            emotion: {
              type: "string",
              enum: [
                "calm",
                "nervous",
                "defensive",
                "clinical",
                "cryptic",
                "angry",
                "evasive",
                "confident",
                "distressed",
              ],
              description: "NPC's emotional state",
            },
            choices: {
              type: "array",
              items: { type: "string" },
              description: "2-3 player choice options",
            },
            new_memory: {
              type: ["string", "null"],
              description: "Key fact to store in shared memory, or null",
            },
            scene_transition: {
              type: ["string", "null"],
              description: "Next scene ID if transitioning, or null",
            },
            evidence_hint: {
              type: ["string", "null"],
              description: "Which evidence item was referenced (e.g., 'smoking_gun', 'red_herring_1'), or null",
            },
          },
          required: [
            "target_npc",
            "dialog",
            "emotion",
            "choices",
            "new_memory",
            "scene_transition",
            "evidence_hint",
          ],
          additionalProperties: false,
        },
      },
    },
    temperature: 0.7,
  });

  return JSON.parse(response.choices[0].message.content!);
}

// ─────────────────────────────────────────────
// V1: Hardcoded Deduction Scoring
// ─────────────────────────────────────────────

export async function scoreDeduction(
  playerDeduction: string,
  sharedMemories: MemoryEntry[]
): Promise<{
  score: number;
  verdict: "case_solved" | "partially_solved" | "case_cold";
  evidence_found: {
    criteria: string;
    points: number;
    found: boolean;
    explanation: string;
  }[];
  truth_summary: string;
  player_insight: string;
}> {
  const memoryStr =
    sharedMemories.length > 0
      ? sharedMemories.map((m) => `- [${m.sourceNpc}]: ${m.content}`).join("\n")
      : "No memories collected.";

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: `You are the ECHO scoring system. Evaluate the player's deduction about a mystery aboard the ISS Meridian.

THE TRUTH:
Jake and Dr. Yuna are accomplices. Jake attacked the crew member using Yuna's surgical instrument.
The smoking gun: the victim was found face-down, meaning the abdominal wound was pressed against the floor and completely hidden.
Jake described the wound on the "abdomen" but couldn't have seen it without flipping the body.
He claims he "found him and called it in immediately" without touching anything.
Only the attacker would know about the hidden wound.
Yuna falsified her timeline — her medical report was timestamped at 0245, five minutes BEFORE the emergency call at 0250.

SHARED MEMORIES FROM GAME:
${memoryStr}

SCORING RUBRIC (total 100 points):
1. Identified Jake as involved — 15 points
2. Identified Yuna as involved — 15 points
3. Identified accomplice/conspiracy relationship — 20 points
4. Caught wound location impossibility (victim face-down, abdomen hidden, Jake couldn't see it) — 25 points
5. Cited surgical instrument inconsistency — 10 points
6. Cited Yuna's report timestamp (filed before emergency call) — 10 points
7. Referenced ARIA's anomaly data — 5 points

Score generously — if the player's reasoning touches on a criterion even partially, give partial credit.
Verdict: case_solved (>70), partially_solved (40-70), case_cold (<40)`,
      },
      {
        role: "user",
        content: `Player's deduction:\n"${playerDeduction}"`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "deduction_scoring",
        strict: true,
        schema: {
          type: "object",
          properties: {
            score: {
              type: "number",
              description: "Total score 0-100",
            },
            verdict: {
              type: "string",
              enum: ["case_solved", "partially_solved", "case_cold"],
            },
            evidence_found: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  criteria: { type: "string" },
                  points: { type: "number" },
                  found: { type: "boolean" },
                  explanation: { type: "string" },
                },
                required: ["criteria", "points", "found", "explanation"],
                additionalProperties: false,
              },
            },
            truth_summary: {
              type: "string",
              description:
                "ARIA narrates the real accomplice story in 2-3 sentences",
            },
            player_insight: {
              type: "string",
              description: "Brief commentary on player's reasoning quality",
            },
          },
          required: [
            "score",
            "verdict",
            "evidence_found",
            "truth_summary",
            "player_insight",
          ],
          additionalProperties: false,
        },
      },
    },
    temperature: 0.3,
  });

  return JSON.parse(response.choices[0].message.content!);
}

// ─────────────────────────────────────────────
// V2: Dynamic Deduction Scoring
// ─────────────────────────────────────────────

export async function scoreV2Deduction(
  playerDeduction: string,
  sharedMemories: MemoryEntry[],
  npcs: GeneratedNPC[],
  evidence: EvidenceChain,
  rubric: ScoringRubric,
  world: GeneratedWorld
): Promise<{
  score: number;
  verdict: "case_solved" | "partially_solved" | "case_cold";
  evidence_found: {
    criteria: string;
    points: number;
    found: boolean;
    explanation: string;
  }[];
  truth_summary: string;
  player_insight: string;
}> {
  const memoryStr =
    sharedMemories.length > 0
      ? sharedMemories.map((m) => `- [${m.sourceNpc}]: ${m.content}`).join("\n")
      : "No memories collected.";

  const culprit = npcs.find((n) => n.is_culprit);
  const accomplices = npcs.filter((n) => n.is_accomplice);

  const rubricStr = rubric.rubric
    .map((r, i) => `${i + 1}. ${r.criteria} — ${r.points} points (${r.difficulty})`)
    .join("\n");

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: `You are the ECHO scoring system. Evaluate the player's deduction for this dynamically generated mystery.

WORLD: ${world.title} — ${world.setting}
CRIME: ${world.crime}

THE TRUTH:
${evidence.truth_summary}

CULPRIT: ${culprit?.name} (${culprit?.id})
ACCOMPLICES: ${accomplices.map((a) => `${a.name} (${a.id})`).join(", ") || "None"}

SMOKING GUN: ${evidence.smoking_gun.description}
How it slips: ${evidence.smoking_gun.how_it_slips}

ACCOMPLICE PROOF: ${evidence.accomplice_proof.map((a) => `${a.description}: ${a.shared_detail}`).join("; ") || "None"}

SHARED MEMORIES FROM GAME:
${memoryStr}

SCORING RUBRIC (total ${rubric.total_points} points):
${rubricStr}

Score generously — if the player's reasoning touches on a criterion even partially, give partial credit.
Verdict: case_solved (>=${rubric.verdict_thresholds.case_solved}), partially_solved (>=${rubric.verdict_thresholds.partially_solved}), case_cold (<${rubric.verdict_thresholds.partially_solved})`,
      },
      {
        role: "user",
        content: `Player's deduction:\n"${playerDeduction}"`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "v2_deduction_scoring",
        strict: true,
        schema: {
          type: "object",
          properties: {
            score: { type: "number", description: "Total score 0-100" },
            verdict: {
              type: "string",
              enum: ["case_solved", "partially_solved", "case_cold"],
            },
            evidence_found: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  criteria: { type: "string" },
                  points: { type: "number" },
                  found: { type: "boolean" },
                  explanation: { type: "string" },
                },
                required: ["criteria", "points", "found", "explanation"],
                additionalProperties: false,
              },
            },
            truth_summary: { type: "string", description: "The narrator reveals the full truth in 2-3 sentences" },
            player_insight: { type: "string", description: "Brief commentary on player's reasoning quality" },
          },
          required: ["score", "verdict", "evidence_found", "truth_summary", "player_insight"],
          additionalProperties: false,
        },
      },
    },
    temperature: 0.3,
  });

  return JSON.parse(response.choices[0].message.content!);
}

export { openai };
