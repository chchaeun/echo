import OpenAI from "openai";
import {
  GeneratedWorld,
  GeneratedNPC,
  EvidenceChain,
  GeneratedScene,
  ScoringRubric,
  GenerationEvent,
  GameSession,
} from "./types";
import {
  worldBuildingSchema,
  npcGenerationSchema,
  evidenceDesignSchema,
  sceneGraphSchema,
  scoringRubricSchema,
} from "./world-schema";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ─────────────────────────────────────────────
// GENERATION PIPELINE
// ─────────────────────────────────────────────

export async function* generateGame(
  concept: string,
  session: GameSession
): AsyncGenerator<GenerationEvent> {
  const startTime = Date.now();

  // Step 1: World Building
  yield { type: "progress", step: "world_building", status: "in_progress", message: "Constructing world..." };
  const world = await generateWorld(concept);
  session.generatedWorld = world;
  yield {
    type: "progress",
    step: "world_building",
    status: "done",
    data: { title: world.title, subtitle: world.subtitle, theme_colors: world.theme_colors },
  };

  // Step 2: NPC Generation
  yield { type: "progress", step: "npc_generation", status: "in_progress", message: "Creating characters..." };
  const npcs = await generateNPCs(world);
  session.generatedNpcs = npcs;
  yield {
    type: "progress",
    step: "npc_generation",
    status: "done",
    data: { npc_count: npcs.length, npc_names: npcs.map((n) => n.name) },
  };

  // Step 3: Evidence Design
  yield { type: "progress", step: "evidence_design", status: "in_progress", message: "Planting evidence..." };
  const evidence = await generateEvidence(world, npcs);
  session.evidenceChain = evidence;
  yield { type: "progress", step: "evidence_design", status: "done" };

  // Step 4: Scene Graph
  yield { type: "progress", step: "scene_graph", status: "in_progress", message: "Designing scenes..." };
  const scenes = await generateSceneGraph(world, npcs, evidence);
  session.generatedScenes = scenes.scenes;
  session.currentScene = scenes.scenes[0]?.id || "scene-1";
  yield {
    type: "progress",
    step: "scene_graph",
    status: "done",
    data: { scene_count: scenes.scenes.length },
  };

  // Step 5: Scoring Rubric
  yield { type: "progress", step: "scoring", status: "in_progress", message: "Calibrating difficulty..." };
  const rubric = await generateScoringRubric(world, npcs, evidence);
  session.scoringRubric = rubric;
  yield { type: "progress", step: "scoring", status: "done" };

  // Record text generation time
  session.generationTimeMsText = Date.now() - startTime;
  session.isV2 = true;
  session.concept = concept;

  // Emit ready — game is playable now
  yield { type: "ready", session_id: session.sessionId };

  // Step 6: Image Generation (runs after ready, in background)
  yield { type: "progress", step: "images", status: "in_progress", message: "Generating scene art..." };
  session.sceneImages = new Map();
  session.imageGenerationDone = false;

  try {
    await generateImages(npcs, world, session);
  } catch (err) {
    console.error("Image generation failed:", err);
  }

  session.imageGenerationDone = true;
  session.generationTimeMsTotal = Date.now() - startTime;
  yield { type: "progress", step: "images", status: "done" };
}

// ─────────────────────────────────────────────
// STEP 1: World Building
// ─────────────────────────────────────────────
async function generateWorld(concept: string): Promise<GeneratedWorld> {
  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: `You are a mystery game designer. Given a concept, generate a complete game world for a detective mystery.
CRITICAL RULES:
- The mystery must be solvable but extremely difficult
- Plant red herrings generously. Make every NPC seem suspicious
- The smoking gun must be a subtle logical impossibility (like a wound location only the attacker could know)
- Theme colors should match the concept atmosphere (dark, moody palettes work best)
- Title should be evocative and max 30 characters
- Victim description should include how/where they were found AND details that are hidden vs visible`,
      },
      {
        role: "user",
        content: `Create a mystery game world for this concept: "${concept}"`,
      },
    ],
    response_format: { type: "json_schema", json_schema: worldBuildingSchema },
    temperature: 0.9,
  });

  return JSON.parse(response.choices[0].message.content!);
}

// ─────────────────────────────────────────────
// STEP 2: NPC Generation
// ─────────────────────────────────────────────
async function generateNPCs(world: GeneratedWorld): Promise<GeneratedNPC[]> {
  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: `You are a mystery game character designer. Generate 3-4 NPCs for this mystery.
RULES:
- The FIRST NPC (index 0) MUST be a narrator/guide character (NOT a suspect). They are neutral, helpful, and guide the investigation. is_culprit: false, is_accomplice: false.
- Exactly 1 NPC must have is_culprit: true (NOT the narrator)
- 0-2 NPCs can have is_accomplice: true (NOT the narrator, NOT the culprit)
- All remaining NPCs are innocent but should seem suspicious
- EVERY NPC needs a convincing apparent_motive
- Accomplices must have coordinated but subtly flawed stories
- Innocent NPCs should have suspicious behavior with innocent explanations
- IDs must be kebab-case (e.g., "detective-jones")
- The culprit CANNOT also be an accomplice
- Visual descriptions should be detailed enough for image generation (age, clothing, expression, posture, distinguishing features)
- Scene backgrounds should be vivid location descriptions`,
      },
      {
        role: "user",
        content: `Generate NPCs for this mystery world:
Title: ${world.title}
Setting: ${world.setting}
Era: ${world.era}
Crime: ${world.crime}
Victim: ${world.victim.name} (${world.victim.role}) — ${world.victim.description}`,
      },
    ],
    response_format: { type: "json_schema", json_schema: npcGenerationSchema },
    temperature: 0.9,
  });

  const result: { npcs: GeneratedNPC[] } = JSON.parse(response.choices[0].message.content!);

  // Validate constraints
  const culprits = result.npcs.filter((n) => n.is_culprit);
  if (culprits.length !== 1) {
    // Fix: ensure exactly one culprit
    if (culprits.length === 0 && result.npcs.length > 1) {
      result.npcs[1].is_culprit = true;
    } else if (culprits.length > 1) {
      for (let i = 1; i < culprits.length; i++) {
        culprits[i].is_culprit = false;
        culprits[i].is_accomplice = true;
      }
    }
  }

  // Narrator must not be culprit/accomplice
  if (result.npcs[0]) {
    result.npcs[0].is_culprit = false;
    result.npcs[0].is_accomplice = false;
  }

  // Culprit cannot be accomplice
  for (const npc of result.npcs) {
    if (npc.is_culprit && npc.is_accomplice) {
      npc.is_accomplice = false;
    }
  }

  // Max 2 accomplices
  const accomplices = result.npcs.filter((n) => n.is_accomplice);
  if (accomplices.length > 2) {
    for (let i = 2; i < accomplices.length; i++) {
      accomplices[i].is_accomplice = false;
    }
  }

  return result.npcs;
}

// ─────────────────────────────────────────────
// STEP 3: Evidence Design
// ─────────────────────────────────────────────
async function generateEvidence(
  world: GeneratedWorld,
  npcs: GeneratedNPC[]
): Promise<EvidenceChain> {
  const npcSummary = npcs
    .map(
      (n) =>
        `- ${n.id} (${n.name}): ${n.role}. Culprit: ${n.is_culprit}. Accomplice: ${n.is_accomplice}. Motive: ${n.apparent_motive}`
    )
    .join("\n");

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: `You are a mystery evidence designer. Design the evidence chain that makes this mystery solvable.
CRITICAL DESIGN PRINCIPLES:
1. SMOKING GUN: One piece of evidence is a logical impossibility that ONLY the culprit could produce (e.g., knowing something they couldn't know, being somewhere they claimed not to be). This must be subtle — embedded in casual dialog, not announced.
2. ACCOMPLICE PROOF: If accomplices exist, their coordinated story must have a cross-reference inconsistency detectable through cross-NPC memory. NPC-A says X, NPC-B references X without being told → proves communication.
3. RED HERRINGS: At least 2 pieces of misleading evidence that point to innocent NPCs. These must be strong enough to genuinely confuse the player.
4. TIMELINE: A timeline of events where at least one entry is falsified by culprit/accomplice.
5. DIFFICULTY: The player should need to cross-reference at least 3 NPCs' testimonies to identify the real culprit. No single NPC interview should make the answer obvious.

Use the NPC ids (not names) for npc_source, npc_a, npc_b, misleads_toward fields.
If there are no accomplices, accomplice_proof should be an empty array.
For timeline entries that are true, set actual_truth to an empty string.`,
      },
      {
        role: "user",
        content: `Design evidence for this mystery:
World: ${world.title} — ${world.setting} (${world.era})
Crime: ${world.crime}
Victim: ${world.victim.name} — ${world.victim.description}

NPCs:
${npcSummary}`,
      },
    ],
    response_format: { type: "json_schema", json_schema: evidenceDesignSchema },
    temperature: 0.8,
  });

  return JSON.parse(response.choices[0].message.content!);
}

// ─────────────────────────────────────────────
// STEP 4: Scene Graph
// ─────────────────────────────────────────────
async function generateSceneGraph(
  world: GeneratedWorld,
  npcs: GeneratedNPC[],
  evidence: EvidenceChain
): Promise<{ scenes: GeneratedScene[]; turns_per_scene: number }> {
  const npcIds = npcs.map((n) => n.id).join(", ");
  const narratorId = npcs[0]?.id || "narrator";

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: `You are a mystery scene designer. Design a scene graph (4-6 scenes) that naturally surfaces evidence through NPC conversations.
RULES:
- Scene flow: introduction → witness interviews → cross-examination → deduction → verdict
- Each scene focuses on 1-2 NPCs and their available_npcs list must include valid NPC ids
- The narrator NPC (${narratorId}) appears in scenes 1, the deduction scene, and the ending scene
- Scenes must be ordered so that the smoking gun can only be detected by combining information from multiple earlier scenes
- The second-to-last scene should be the deduction scene (is_deduction: true) where the player submits their theory
- The LAST scene should be the ending scene (is_ending: true) showing the verdict
- Scene ids should be like "scene-1", "scene-2", etc.
- background_npc must be a valid NPC id from available_npcs
- transitions.next should point to the next scene id; for the last scene, use empty string
- evidence_surfaced should list which evidence items can emerge in this scene (e.g., "smoking_gun", "red_herring_1", "accomplice_proof_1")
- turns_per_scene should be 3-5`,
      },
      {
        role: "user",
        content: `Design scenes for this mystery:
World: ${world.title} — ${world.setting}
NPCs: ${npcIds}
Narrator: ${narratorId}
Smoking gun: ${evidence.smoking_gun.description} (source: ${evidence.smoking_gun.npc_source})
Red herrings: ${evidence.red_herrings.map((r) => r.description).join("; ")}
Accomplice proof: ${evidence.accomplice_proof.map((a) => a.description).join("; ") || "None"}`,
      },
    ],
    response_format: { type: "json_schema", json_schema: sceneGraphSchema },
    temperature: 0.8,
  });

  return JSON.parse(response.choices[0].message.content!);
}

// ─────────────────────────────────────────────
// STEP 5: Scoring Rubric
// ─────────────────────────────────────────────
async function generateScoringRubric(
  world: GeneratedWorld,
  npcs: GeneratedNPC[],
  evidence: EvidenceChain
): Promise<ScoringRubric> {
  const culprit = npcs.find((n) => n.is_culprit);
  const accomplices = npcs.filter((n) => n.is_accomplice);

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: `You are a mystery scoring system designer. Create a scoring rubric (exactly 100 total points).
DISTRIBUTION:
- Identifying the culprit alone: ~20 points (easy partial credit)
- Identifying the smoking gun: ~25 points (the hardest finding)
- Identifying accomplice relationships: ~20 points (if applicable, otherwise redistribute)
- Citing specific evidence details: remaining points
- A player who guesses the culprit without reasoning should score <40
- A player who explains the full conspiracy should score >80
- verdict_thresholds: case_solved typically 70, partially_solved typically 35
- total_points MUST equal exactly 100`,
      },
      {
        role: "user",
        content: `Create scoring rubric for:
Crime: ${world.crime}
Culprit: ${culprit?.name} (${culprit?.id})
Accomplices: ${accomplices.map((a) => `${a.name} (${a.id})`).join(", ") || "None"}
Smoking gun: ${evidence.smoking_gun.description}
Accomplice proof: ${evidence.accomplice_proof.map((a) => a.description).join("; ") || "None"}
Red herrings: ${evidence.red_herrings.map((r) => r.description).join("; ")}
Truth: ${evidence.truth_summary}`,
      },
    ],
    response_format: { type: "json_schema", json_schema: scoringRubricSchema },
    temperature: 0.5,
  });

  return JSON.parse(response.choices[0].message.content!);
}

// ─────────────────────────────────────────────
// STEP 6: Image Generation (DALL-E 3)
// ─────────────────────────────────────────────
async function generateImages(
  npcs: GeneratedNPC[],
  world: GeneratedWorld,
  session: GameSession
): Promise<void> {
  const imagePromises = npcs.map(async (npc) => {
    // Build a safe prompt — strip anything that might trigger content policy
    const safeBackground = sanitizeForDalle(npc.scene_background);
    const safeVisual = sanitizeForDalle(npc.visual_description);
    const safeEra = sanitizeForDalle(world.era);

    const prompts = [
      `Cinematic illustration, ${safeEra} aesthetic. ${safeBackground}. Character portrait: ${safeVisual}. Atmospheric lighting, dramatic composition, visual novel style painting. No text, no UI, no watermarks.`,
      `Digital painting of a character in a ${safeEra} setting. Environment: ${safeBackground}. The character: ${safeVisual}. Moody cinematic lighting, painterly style. No text or labels.`,
      `Stylized portrait illustration. A person in a ${safeEra} environment. Beautiful scenic background. Dramatic lighting, anime-inspired visual novel art style. No text.`,
    ];

    for (let attempt = 0; attempt < prompts.length; attempt++) {
      try {
        const response = await openai.images.generate({
          model: "dall-e-3",
          prompt: prompts[attempt],
          size: "1024x1024",
          quality: "standard",
          n: 1,
        });

        const imageUrl = response.data?.[0]?.url;
        if (imageUrl) {
          const imgResponse = await fetch(imageUrl);
          const buffer = await imgResponse.arrayBuffer();
          const base64 = Buffer.from(buffer).toString("base64");
          const dataUrl = `data:image/png;base64,${base64}`;
          session.sceneImages!.set(npc.id, dataUrl);
          break; // Success — stop retrying
        }
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : String(err);
        console.error(`Image attempt ${attempt + 1} failed for ${npc.id}: ${errMsg}`);
        // If not a content policy error, don't retry with fallback prompts
        if (!errMsg.includes("content_policy") && !errMsg.includes("safety")) {
          break;
        }
        // Otherwise try next (safer) prompt
      }
    }
  });

  await Promise.allSettled(imagePromises);
}

function sanitizeForDalle(text: string): string {
  // Remove words/phrases that commonly trigger DALL-E content policy
  return text
    .replace(/\b(blood|bloody|bleeding|wound|stabbed|stabbing|murdered|murder|corpse|dead body|killing|knife|gun|weapon|violent|gore|assault|attacked|beaten)\b/gi, "")
    .replace(/\b(nude|naked|undressed|sexy|seductive)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
