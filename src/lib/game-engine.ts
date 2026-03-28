import {
  getGameEngineDecision,
  getV2GameEngineDecision,
  streamNpcResponse,
  buildNpcSystemPrompt,
  scoreDeduction,
  scoreV2Deduction,
} from "./openai";
import { addMemory, getMemoriesForNPC } from "./memory";
import { GameSession, ConversationTurn, GameEngineDecision } from "./types";
import { NPCS } from "./npcs";
import { SCENES } from "./story-graph";
import { updateSession } from "./session-store";

// ─────────────────────────────────────────────
// V1 Game Turn Processing (original hardcoded game)
// ─────────────────────────────────────────────

export async function processGameTurn(
  session: GameSession,
  playerChoice: string
): Promise<ReadableStream<Uint8Array>> {
  // Route to v2 if this is a generated game
  if (session.isV2) {
    return processV2GameTurn(session, playerChoice);
  }

  const scene = SCENES[session.currentScene];
  const memories = getMemoriesForNPC(session, "engine");
  const encoder = new TextEncoder();

  const recentHistory = session.conversationHistory
    .slice(-6)
    .map(
      (t) =>
        `[Turn ${t.turnNumber}] Player: "${t.playerChoice}" → ${t.routedNpcId}: "${t.npcResponse}"`
    )
    .join("\n");

  session.turnCount++;

  const decision: GameEngineDecision = await getGameEngineDecision(
    playerChoice,
    scene.description,
    scene.availableNpcs,
    recentHistory,
    memories,
    session.currentScene,
    session.turnCount
  );

  if (decision.new_memory) {
    addMemory(session, decision.target_npc, decision.new_memory, [
      session.currentScene,
    ]);
  }

  const previousScene = session.currentScene;
  if (decision.scene_transition && SCENES[decision.scene_transition]) {
    session.currentScene = decision.scene_transition;
  }

  const turn: ConversationTurn = {
    playerChoice,
    routedNpcId: decision.target_npc,
    npcResponse: decision.dialog,
    choicesOffered: decision.choices,
    turnNumber: session.turnCount,
    sceneId: session.currentScene,
  };
  session.conversationHistory.push(turn);
  updateSession(session);

  const npc = NPCS[decision.target_npc];
  const memoriesForPrompt = getMemoriesForNPC(session, decision.target_npc);

  return new ReadableStream({
    async start(controller) {
      const engineEvent = {
        type: "engine",
        data: {
          npc_id: decision.target_npc,
          npc_name: npc?.name || decision.target_npc,
          emotion: decision.emotion,
          memories_loaded: memoriesForPrompt.map((m) => m.content),
          scene: session.currentScene,
          previous_scene: previousScene,
          scene_title: SCENES[session.currentScene]?.title || "",
        },
      };
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify(engineEvent)}\n\n`)
      );

      const dialogTokens = decision.dialog;
      for (const char of dialogTokens) {
        const tokenEvent = {
          type: "dialog",
          data: { token: char },
        };
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(tokenEvent)}\n\n`)
        );
      }

      const choicesEvent = {
        type: "choices",
        data: {
          choices: decision.choices,
          scene_transition: decision.scene_transition,
          is_deduction: SCENES[session.currentScene]?.isDeduction || false,
        },
      };
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify(choicesEvent)}\n\n`)
      );

      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`)
      );
      controller.close();
    },
  });
}

// ─────────────────────────────────────────────
// V2 Game Turn Processing (generated game)
// ─────────────────────────────────────────────

async function processV2GameTurn(
  session: GameSession,
  playerChoice: string
): Promise<ReadableStream<Uint8Array>> {
  const scenes = session.generatedScenes || [];
  const npcs = session.generatedNpcs || [];
  const evidence = session.evidenceChain;
  const world = session.generatedWorld;

  const currentScene = scenes.find((s) => s.id === session.currentScene);
  if (!currentScene) {
    throw new Error(`Scene not found: ${session.currentScene}`);
  }

  const memories = getMemoriesForNPC(session, "engine");
  const encoder = new TextEncoder();

  const recentHistory = session.conversationHistory
    .slice(-6)
    .map(
      (t) =>
        `[Turn ${t.turnNumber}] Player: "${t.playerChoice}" → ${t.routedNpcId}: "${t.npcResponse}"`
    )
    .join("\n");

  session.turnCount++;

  // Demo mode: force deduction at turn 10
  const DEMO_MAX_TURNS = 10;
  if (session.demoMode && session.turnCount >= DEMO_MAX_TURNS) {
    const deductionScene = scenes.find((s) => s.is_deduction);
    if (deductionScene && !currentScene.is_deduction && !currentScene.is_ending) {
      const previousScene = session.currentScene;
      session.currentScene = deductionScene.id;

      const narrator = npcs[0];
      const forcedDialog = "Time's up, detective. Present your theory — who committed the crime, and why?";

      const turn: ConversationTurn = {
        playerChoice,
        routedNpcId: narrator?.id || "narrator",
        npcResponse: forcedDialog,
        choicesOffered: [],
        turnNumber: session.turnCount,
        sceneId: deductionScene.id,
      };
      session.conversationHistory.push(turn);
      updateSession(session);

      const encoder = new TextEncoder();
      return new ReadableStream({
        async start(controller) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "engine", data: { npc_id: narrator?.id || "narrator", npc_name: narrator?.name || "Narrator", emotion: "serious", memories_loaded: [], scene: deductionScene.id, previous_scene: previousScene, scene_title: deductionScene.title } })}\n\n`));
          for (const char of forcedDialog) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "dialog", data: { token: char } })}\n\n`));
          }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "choices", data: { choices: [], scene_transition: deductionScene.id, is_deduction: true } })}\n\n`));
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`));
          controller.close();
        },
      });
    }
  }

  // Build NPC info string for the engine
  const npcInfoStr = npcs
    .map((n) => {
      let info = `${n.id} (${n.name}): ${n.role}. Personality: ${n.personality}`;
      if (n.is_culprit) info += ` [CULPRIT - Secret: ${n.secret_directive}]`;
      if (n.is_accomplice) info += ` [ACCOMPLICE - Secret: ${n.secret_directive}]`;
      return info;
    })
    .join("\n\n");

  // Evidence info for the engine
  const evidenceStr = evidence
    ? `SMOKING GUN: ${evidence.smoking_gun.description}
How it slips: ${evidence.smoking_gun.how_it_slips}
Source NPC: ${evidence.smoking_gun.npc_source}

ACCOMPLICE PROOF: ${evidence.accomplice_proof.map((a) => `${a.description} (${a.npc_a} ↔ ${a.npc_b}: ${a.shared_detail})`).join("\n")}

RED HERRINGS: ${evidence.red_herrings.map((r) => `${r.description} → points to ${r.misleads_toward}`).join("\n")}

TRUTH: ${evidence.truth_summary}`
    : "";

  // Scene transition logic
  const sceneIdx = scenes.findIndex((s) => s.id === session.currentScene);
  const nextSceneId = currentScene.transitions.next || "";
  const sceneTurnCount = session.conversationHistory.filter(
    (t) => t.sceneId === session.currentScene
  ).length;
  const turnsPerScene = 4; // default

  let transitionHint = `Stay in current scene. Need more conversation turns.`;
  if (sceneTurnCount >= turnsPerScene + 2) {
    transitionHint = `MUST TRANSITION NOW to ${nextSceneId}. Set scene_transition to "${nextSceneId}".`;
  } else if (sceneTurnCount >= turnsPerScene) {
    transitionHint = `You may transition to ${nextSceneId} when it feels natural.`;
  }
  if (currentScene.is_deduction || currentScene.is_ending || !nextSceneId) {
    transitionHint = "This is the final scene. Do not transition.";
  }

  const decision = await getV2GameEngineDecision(
    playerChoice,
    currentScene,
    npcs.filter((n) => currentScene.available_npcs.includes(n.id)),
    recentHistory,
    memories,
    npcInfoStr,
    evidenceStr,
    transitionHint,
    session.currentScene,
    session.turnCount,
    world
  );

  if (decision.new_memory) {
    addMemory(session, decision.target_npc, decision.new_memory, [
      session.currentScene,
    ]);
  }

  const previousScene = session.currentScene;
  if (decision.scene_transition) {
    const validScene = scenes.find((s) => s.id === decision.scene_transition);
    if (validScene) {
      session.currentScene = decision.scene_transition;
    }
  }

  const currentSceneNow = scenes.find((s) => s.id === session.currentScene);

  const turn: ConversationTurn = {
    playerChoice,
    routedNpcId: decision.target_npc,
    npcResponse: decision.dialog,
    choicesOffered: decision.choices,
    turnNumber: session.turnCount,
    sceneId: session.currentScene,
  };
  session.conversationHistory.push(turn);
  updateSession(session);

  const npc = npcs.find((n) => n.id === decision.target_npc);
  const memoriesForPrompt = getMemoriesForNPC(session, decision.target_npc);

  return new ReadableStream({
    async start(controller) {
      const engineEvent = {
        type: "engine",
        data: {
          npc_id: decision.target_npc,
          npc_name: npc?.name || decision.target_npc,
          emotion: decision.emotion,
          memories_loaded: memoriesForPrompt.map((m) => m.content),
          scene: session.currentScene,
          previous_scene: previousScene,
          scene_title: currentSceneNow?.title || "",
          evidence_hint: decision.evidence_hint || null,
        },
      };
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify(engineEvent)}\n\n`)
      );

      for (const char of decision.dialog) {
        const tokenEvent = { type: "dialog", data: { token: char } };
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(tokenEvent)}\n\n`)
        );
      }

      const choicesEvent = {
        type: "choices",
        data: {
          choices: decision.choices,
          scene_transition: decision.scene_transition,
          is_deduction: currentSceneNow?.is_deduction || false,
        },
      };
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify(choicesEvent)}\n\n`)
      );

      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`)
      );
      controller.close();
    },
  });
}

// ─────────────────────────────────────────────
// Deduction Processing
// ─────────────────────────────────────────────

export async function processDeduction(
  session: GameSession,
  deductionText: string
) {
  const memories = getMemoriesForNPC(session, "engine");

  if (session.isV2) {
    const scoring = await scoreV2Deduction(
      deductionText,
      memories,
      session.generatedNpcs || [],
      session.evidenceChain!,
      session.scoringRubric!,
      session.generatedWorld!
    );

    // Move to ending scene
    const endingScene = session.generatedScenes?.find((s) => s.is_ending);
    if (endingScene) {
      session.currentScene = endingScene.id;
    }
    session.endingPath = scoring.verdict;
    updateSession(session);
    return scoring;
  }

  // v1 scoring
  const scoring = await scoreDeduction(deductionText, memories);
  session.currentScene = "scene-5";
  session.endingPath = scoring.verdict;
  updateSession(session);
  return scoring;
}

// ─────────────────────────────────────────────
// Opening Narration
// ─────────────────────────────────────────────

export async function getOpeningNarration(
  session: GameSession
): Promise<ReadableStream<Uint8Array>> {
  // V2: dynamic opening narration
  if (session.isV2) {
    return getV2OpeningNarration(session);
  }

  // V1: hardcoded opening
  const encoder = new TextEncoder();
  const openingDialog = `Officer, welcome to the ISS Meridian bridge. Emergency Protocol ECHO-7 activated at 0247 hours. A crew member has been found unconscious in Sector 4 with a severe abdominal wound. The victim was discovered face-down. All personnel are confined to quarters pending your investigation. I have compiled preliminary sensor data for your review. How would you like to proceed?`;

  session.turnCount = 0;

  const turn: ConversationTurn = {
    playerChoice: "[Game Start]",
    routedNpcId: "aria",
    npcResponse: openingDialog,
    choicesOffered: [
      "Review ARIA's sensor data",
      "Proceed to interview the witness",
      "Ask about the victim's identity",
    ],
    turnNumber: 0,
    sceneId: "scene-1",
  };
  session.conversationHistory.push(turn);
  updateSession(session);

  return new ReadableStream({
    async start(controller) {
      const engineEvent = {
        type: "engine",
        data: {
          npc_id: "aria",
          npc_name: "ARIA",
          emotion: "cryptic",
          memories_loaded: [],
          scene: "scene-1",
          previous_scene: null,
          scene_title: "Awakening",
        },
      };
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify(engineEvent)}\n\n`)
      );

      for (const char of openingDialog) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "dialog", data: { token: char } })}\n\n`
          )
        );
      }

      const choicesEvent = {
        type: "choices",
        data: {
          choices: [
            "Review ARIA's sensor data",
            "Proceed to interview the witness",
            "Ask about the victim's identity",
          ],
          scene_transition: null,
          is_deduction: false,
        },
      };
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify(choicesEvent)}\n\n`)
      );

      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`)
      );
      controller.close();
    },
  });
}

// ─────────────────────────────────────────────
// V2 Opening Narration (from generated narrator NPC)
// ─────────────────────────────────────────────

async function getV2OpeningNarration(
  session: GameSession
): Promise<ReadableStream<Uint8Array>> {
  const encoder = new TextEncoder();
  const world = session.generatedWorld;
  const npcs = session.generatedNpcs;
  const scenes = session.generatedScenes;

  if (!world || !npcs || !npcs.length || !scenes || !scenes.length) {
    throw new Error("V2 session missing generated data");
  }

  const narrator = npcs[0]; // First NPC is always the narrator
  const firstScene = scenes[0];

  // Generate dynamic opening narration
  const openingDialog = `Welcome, detective. ${world.setting} ${world.crime} The victim, ${world.victim.name} — ${world.victim.role} — ${world.victim.description} Your investigation begins now. How would you like to proceed?`;

  session.turnCount = 0;
  session.currentScene = firstScene.id;

  // Generate opening choices based on available NPCs and scene
  const otherNpcs = npcs.filter((n) => n.id !== narrator.id).slice(0, 2);
  const openingChoices = [
    `Ask ${narrator.name} for a briefing`,
    ...otherNpcs.map((n) => `Go interview ${n.name}`),
  ];
  if (openingChoices.length < 3) {
    openingChoices.push("Examine the crime scene");
  }

  const turn: ConversationTurn = {
    playerChoice: "[Game Start]",
    routedNpcId: narrator.id,
    npcResponse: openingDialog,
    choicesOffered: openingChoices,
    turnNumber: 0,
    sceneId: firstScene.id,
  };
  session.conversationHistory.push(turn);
  updateSession(session);

  return new ReadableStream({
    async start(controller) {
      const engineEvent = {
        type: "engine",
        data: {
          npc_id: narrator.id,
          npc_name: narrator.name,
          emotion: "calm",
          memories_loaded: [],
          scene: firstScene.id,
          previous_scene: null,
          scene_title: firstScene.title,
        },
      };
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify(engineEvent)}\n\n`)
      );

      for (const char of openingDialog) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "dialog", data: { token: char } })}\n\n`
          )
        );
      }

      const choicesEvent = {
        type: "choices",
        data: {
          choices: openingChoices,
          scene_transition: null,
          is_deduction: false,
        },
      };
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify(choicesEvent)}\n\n`)
      );

      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`)
      );
      controller.close();
    },
  });
}
