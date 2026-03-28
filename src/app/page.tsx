"use client";

import { useState, useRef, useCallback, useEffect } from "react";

// ==================== SOUND ENGINE (Web Audio API) ====================
class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  private getCtx(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext();
    return this.ctx;
  }

  toggle() { this.enabled = !this.enabled; return this.enabled; }

  click() {
    if (!this.enabled) return;
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain).connect(ctx.destination);
    osc.frequency.value = 800;
    osc.type = "sine";
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.06);
  }

  tick() {
    if (!this.enabled) return;
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain).connect(ctx.destination);
    osc.frequency.value = 1200 + Math.random() * 400;
    osc.type = "square";
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.02);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.02);
  }

  whoosh() {
    if (!this.enabled) return;
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain).connect(ctx.destination);
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(200, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.15);
    osc.frequency.exponentialRampToValueAtTime(100, ctx.currentTime + 0.4);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.4);
  }

  systemBoot() {
    if (!this.enabled) return;
    const ctx = this.getCtx();
    [400, 600, 800].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain).connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = "sine";
      const t = ctx.currentTime + i * 0.12;
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  submit() {
    if (!this.enabled) return;
    const ctx = this.getCtx();
    [523, 659, 784, 1047].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain).connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = "sine";
      const t = ctx.currentTime + i * 0.1;
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }
}

const sfx = typeof window !== "undefined" ? new SoundEngine() : null;

// Types
interface EngineData {
  npc_id: string;
  npc_name: string;
  emotion: string;
  memories_loaded: string[];
  scene: string;
  previous_scene: string | null;
  scene_title: string;
  evidence_hint?: string | null;
}

interface ChoicesData {
  choices: string[];
  scene_transition: string | null;
  is_deduction: boolean;
}

interface EvidenceItem {
  criteria: string;
  points: number;
  found: boolean;
  explanation: string;
}

interface DeductionResult {
  score: number;
  verdict: "case_solved" | "partially_solved" | "case_cold";
  evidence_found: EvidenceItem[];
  truth_summary: string;
  player_insight: string;
}

interface ThemeColors {
  primary: string;
  accent: string;
  bg_dark: string;
  bg_panel: string;
  warning: string;
  success: string;
}

interface GenerationStep {
  step: string;
  status: "pending" | "in_progress" | "done";
  message?: string;
}

type GameScreen = "concept_input" | "generation_loading" | "title" | "scene" | "system" | "deduction" | "ending" | "memory" | "loading";

const NPC_PORTRAITS: Record<string, string> = {
  aria: "/assets/characters/aria.png",
  jake: "/assets/characters/jake.png",
  yuna: "/assets/characters/yuna.png",
};

const NPC_DISPLAY: Record<string, string> = {
  aria: "ARIA \u2014 Ship AI",
  jake: "Jake \u2014 Crew Member",
  yuna: "Dr. Yuna \u2014 Ship Medic",
};

const SCENE_BGS: Record<string, string> = {
  "scene-1": "/assets/backgrounds/bridge.png",
  "scene-2": "/assets/backgrounds/corridor.png",
  "scene-3": "/assets/backgrounds/medbay.png",
  "scene-4": "/assets/backgrounds/bridge.png",
  "scene-5": "/assets/backgrounds/bridge.png",
};

const SCENE_TITLES: Record<string, string> = {
  "scene-1": "Scene 1: Awakening",
  "scene-2": "Scene 2: The Witness",
  "scene-3": "Scene 3: The Expert",
  "scene-4": "Scene 4: The Deduction",
  "scene-5": "Scene 5: Investigation Report",
};

const PLACEHOLDER_CONCEPTS = [
  "Murder at a Renaissance art gallery...",
  "Sabotage on a Mars colony...",
  "Poisoning at a 1920s jazz club...",
  "Theft in a cyberpunk megacorp...",
  "Disappearance at a Victorian séance...",
  "Betrayal at a deep-sea research station...",
];

const GENERATION_STEPS = [
  { key: "world_building", label: "World" },
  { key: "npc_generation", label: "NPCs" },
  { key: "evidence_design", label: "Evidence" },
  { key: "scene_graph", label: "Scenes" },
  { key: "scoring", label: "Scoring" },
  { key: "images", label: "Art" },
];

export default function Home() {
  const [screen, setScreen] = useState<GameScreen>("concept_input");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [currentScene, setCurrentScene] = useState("scene-1");
  const [currentNpc, setCurrentNpc] = useState("aria");
  const [turnCount, setTurnCount] = useState(0);
  const [dialogText, setDialogText] = useState("");
  const [choices, setChoices] = useState<string[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [isDeduction, setIsDeduction] = useState(false);
  const [deductionText, setDeductionText] = useState("");
  const [deductionResult, setDeductionResult] = useState<DeductionResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [engineData, setEngineData] = useState<EngineData | null>(null);
  const [previousNpc, setPreviousNpc] = useState<string | null>(null);
  const [memoryCards, setMemoryCards] = useState<{ npc: string; text: string; scene: string; turn: number }[]>([]);
  const [currentEmotion, setCurrentEmotion] = useState("calm");
  const [totalLatency, setTotalLatency] = useState(0);
  const [apiCalls, setApiCalls] = useState(0);

  // V2 state
  const [isV2, setIsV2] = useState(false);
  const [concept, setConcept] = useState("");
  const [generatedTitle, setGeneratedTitle] = useState("");
  const [generatedSubtitle, setGeneratedSubtitle] = useState("");
  const [themeColors, setThemeColors] = useState<ThemeColors | null>(null);
  const [generatedNpcNames, setGeneratedNpcNames] = useState<string[]>([]);
  const [generatedNpcIds, setGeneratedNpcIds] = useState<string[]>([]);
  const [genSteps, setGenSteps] = useState<GenerationStep[]>(
    GENERATION_STEPS.map((s) => ({ step: s.key, status: "pending" as const }))
  );
  const [genElapsed, setGenElapsed] = useState(0);
  const [genSceneCount, setGenSceneCount] = useState(0);
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [v2NpcDisplay, setV2NpcDisplay] = useState<Record<string, string>>({});
  const [v2SceneTitles, setV2SceneTitles] = useState<Record<string, string>>({});
  const [demoMode, setDemoMode] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setDemoMode(params.get("demo") === "true");
  }, []);

  const fullTextRef = useRef("");
  const typewriterRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dialogTextRef = useRef("");
  const pendingChoicesRef = useRef<string[]>([]);
  const pendingIsDeductionRef = useRef(false);
  const onTypewriterDoneRef = useRef<(() => void) | null>(null);
  const systemTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSystemDataRef = useRef<{ dialog: string; choices: string[]; isDeduction: boolean } | null>(null);
  const genTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Rotate placeholder text
  useEffect(() => {
    const interval = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % PLACEHOLDER_CONCEPTS.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (typewriterRef.current) clearTimeout(typewriterRef.current);
      if (systemTimerRef.current) clearTimeout(systemTimerRef.current);
      if (genTimerRef.current) clearInterval(genTimerRef.current);
    };
  }, []);

  // Apply dynamic theme colors
  useEffect(() => {
    if (themeColors && isV2) {
      const root = document.documentElement;
      root.style.setProperty("--primary", themeColors.primary);
      root.style.setProperty("--accent", themeColors.accent);
      root.style.setProperty("--bg-dark", themeColors.bg_dark);
      root.style.setProperty("--bg-panel", themeColors.bg_panel);
      root.style.setProperty("--warning", themeColors.warning);
      root.style.setProperty("--success", themeColors.success);
    }
  }, [themeColors, isV2]);

  const resetThemeColors = useCallback(() => {
    const root = document.documentElement;
    root.style.setProperty("--primary", "#4a6fa5");
    root.style.setProperty("--accent", "#7b68ee");
    root.style.setProperty("--bg-dark", "#0a0f1a");
    root.style.setProperty("--bg-panel", "#0d1424");
    root.style.setProperty("--warning", "#e85d4a");
    root.style.setProperty("--success", "#4a8c5c");
  }, []);

  const finishTypewriter = useCallback(() => {
    setIsTyping(false);
    if (pendingChoicesRef.current.length > 0) {
      setChoices(pendingChoicesRef.current);
      setIsDeduction(pendingIsDeductionRef.current);
      if (pendingIsDeductionRef.current) {
        setTimeout(() => setScreen("deduction"), 2000);
      }
    }
    if (onTypewriterDoneRef.current) {
      onTypewriterDoneRef.current();
      onTypewriterDoneRef.current = null;
    }
  }, []);

  const typewrite = useCallback((text: string, queuedChoices?: string[], queuedIsDeduction?: boolean) => {
    if (typewriterRef.current) clearTimeout(typewriterRef.current);
    fullTextRef.current = text;
    dialogTextRef.current = "";
    pendingChoicesRef.current = queuedChoices || [];
    pendingIsDeductionRef.current = queuedIsDeduction || false;
    setDialogText("");
    setIsTyping(true);
    setChoices([]);

    let i = 0;
    const tick = () => {
      if (i < text.length) {
        dialogTextRef.current += text[i];
        setDialogText(dialogTextRef.current);
        i++;
        if (i % 3 === 0) sfx?.tick();
        typewriterRef.current = setTimeout(tick, 25);
      } else {
        finishTypewriter();
      }
    };
    tick();
  }, [finishTypewriter]);

  const skipTypewriter = useCallback(() => {
    if (typewriterRef.current) clearTimeout(typewriterRef.current);
    setDialogText(fullTextRef.current);
    dialogTextRef.current = fullTextRef.current;
    finishTypewriter();
  }, [finishTypewriter]);

  // Process SSE stream
  const processStream = useCallback(async (
    response: Response,
    onEngine: (data: EngineData) => void,
    onDialogComplete: (text: string) => void,
    onChoices: (data: ChoicesData) => void,
  ) => {
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let dialogBuffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        try {
          const event = JSON.parse(line.slice(6));
          if (event.type === "engine") {
            onEngine(event.data);
          } else if (event.type === "dialog") {
            dialogBuffer += event.data.token;
          } else if (event.type === "choices") {
            onDialogComplete(dialogBuffer);
            onChoices(event.data);
          }
        } catch {
          // skip malformed events
        }
      }
    }
  }, []);

  const advanceFromSystem = useCallback((dialog: string, choices: string[], isDeductionNext: boolean) => {
    if (systemTimerRef.current) {
      clearTimeout(systemTimerRef.current);
      systemTimerRef.current = null;
    }
    pendingSystemDataRef.current = null;
    setScreen("scene");
    typewrite(dialog, choices, isDeductionNext);
  }, [typewrite]);

  const handleSystemClick = useCallback(() => {
    if (pendingSystemDataRef.current) {
      const { dialog, choices, isDeduction: isDeductionNext } = pendingSystemDataRef.current;
      advanceFromSystem(dialog, choices, isDeductionNext);
    }
  }, [advanceFromSystem]);

  // Reset to concept input
  const goToConceptInput = useCallback(() => {
    setScreen("concept_input");
    setSessionId(null);
    setIsV2(false);
    setTurnCount(0);
    setDeductionResult(null);
    setDeductionText("");
    setCurrentScene("scene-1");
    setCurrentNpc("aria");
    setMemoryCards([]);
    setTotalLatency(0);
    setApiCalls(0);
    setConcept("");
    setGeneratedTitle("");
    setGeneratedSubtitle("");
    setThemeColors(null);
    setGeneratedNpcNames([]);
    setGeneratedNpcIds([]);
    setV2NpcDisplay({});
    setV2SceneTitles({});
    resetThemeColors();
  }, [resetThemeColors]);

  // Replay same mystery
  const replaySameMystery = useCallback(() => {
    setScreen("title");
    setTurnCount(0);
    setDeductionResult(null);
    setDeductionText("");
    setMemoryCards([]);
    setTotalLatency(0);
    setApiCalls(0);
  }, []);

  // ==================== V2: GENERATE MYSTERY ====================
  const generateMystery = useCallback(async () => {
    if (concept.trim().length < 10 || isGenerating) return;
    sfx?.click();
    setIsGenerating(true);
    setIsV2(true);
    setScreen("generation_loading");
    setGenSteps(GENERATION_STEPS.map((s) => ({ step: s.key, status: "pending" as const })));
    setGenElapsed(0);
    setGeneratedTitle("");
    setGeneratedSubtitle("");
    setGeneratedNpcNames([]);
    setGeneratedNpcIds([]);
    setGenSceneCount(0);

    // Start elapsed timer
    const startTime = Date.now();
    genTimerRef.current = setInterval(() => {
      setGenElapsed(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);

    try {
      const res = await fetch("/api/game/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ concept: concept.trim(), demoMode }),
      });

      const sid = res.headers.get("X-Session-Id") || "";
      setSessionId(sid);

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let readySid = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(line.slice(6));

            if (event.type === "progress") {
              setGenSteps((prev) =>
                prev.map((s) =>
                  s.step === event.step
                    ? { ...s, status: event.status, message: event.message }
                    : s
                )
              );

              // Extract data from completed steps
              if (event.status === "done" && event.data) {
                if (event.step === "world_building") {
                  setGeneratedTitle(event.data.title || "");
                  setGeneratedSubtitle(event.data.subtitle || "");
                  if (event.data.theme_colors) {
                    setThemeColors(event.data.theme_colors);
                  }
                }
                if (event.step === "npc_generation") {
                  setGeneratedNpcNames(event.data.npc_names || []);
                }
                if (event.step === "scene_graph") {
                  setGenSceneCount(event.data.scene_count || 0);
                }
              }
            }

            if (event.type === "ready") {
              readySid = event.session_id;

              // Fetch world data for NPC display info
              try {
                const worldRes = await fetch(`/api/game/${readySid}/world`);
                if (worldRes.ok) {
                  const worldData = await worldRes.json();
                  if (worldData.npcs) {
                    const npcDisp: Record<string, string> = {};
                    const npcIds: string[] = [];
                    for (const npc of worldData.npcs) {
                      npcDisp[npc.id] = `${npc.name} \u2014 ${npc.role}`;
                      npcIds.push(npc.id);
                    }
                    setV2NpcDisplay(npcDisp);
                    setGeneratedNpcIds(npcIds);
                  }
                  if (worldData.scenes) {
                    const sTitles: Record<string, string> = {};
                    for (const s of worldData.scenes) {
                      sTitles[s.id] = s.title;
                    }
                    setV2SceneTitles(sTitles);
                  }
                }
              } catch {
                // Non-critical
              }

              // Transition to title screen
              if (genTimerRef.current) clearInterval(genTimerRef.current);
              setTimeout(() => {
                setScreen("title");
                setIsGenerating(false);
              }, 1500);
            }

            if (event.type === "error") {
              console.error("Generation error:", event.message);
              if (genTimerRef.current) clearInterval(genTimerRef.current);
              setIsGenerating(false);
              setScreen("concept_input");
              resetThemeColors();
              setIsV2(false);
            }
          } catch {
            // skip malformed
          }
        }
      }
    } catch (err) {
      console.error("Generate error:", err);
      if (genTimerRef.current) clearInterval(genTimerRef.current);
      setIsGenerating(false);
      setScreen("concept_input");
      resetThemeColors();
      setIsV2(false);
    }
  }, [concept, isGenerating, resetThemeColors]);

  // ==================== START GAME ====================
  const startGame = useCallback(async () => {
    sfx?.click();
    setIsLoading(true);
    setScreen("loading");
    setTurnCount(0);
    setDeductionResult(null);
    setDeductionText("");
    setMemoryCards([]);

    try {
      const t0 = performance.now();

      const body = isV2 && sessionId ? { session_id: sessionId } : undefined;
      const res = await fetch("/api/game/start", {
        method: "POST",
        headers: body ? { "Content-Type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
      });

      if (!res.ok) {
        // Session lost (e.g., server restart wiped in-memory store)
        console.error("Start failed:", res.status, await res.text());
        if (isV2) {
          // Go back to concept input to re-generate
          goToConceptInput();
        } else {
          setScreen("concept_input");
        }
        return;
      }

      const sid = isV2 ? sessionId : res.headers.get("X-Session-Id") || "";
      if (!isV2) setSessionId(sid);

      let receivedEngine = false;
      let dialogComplete = "";
      let receivedChoices: string[] = [];

      await processStream(
        res,
        (engine) => {
          receivedEngine = true;
          setCurrentNpc(engine.npc_id);
          setCurrentScene(engine.scene);
          setCurrentEmotion(engine.emotion);
          setEngineData(engine);
        },
        (text) => {
          dialogComplete = text;
        },
        (choicesData) => {
          receivedChoices = choicesData.choices;
          setIsDeduction(choicesData.is_deduction);
        },
      );

      // If no engine event was received, the stream was malformed
      if (!receivedEngine || !dialogComplete) {
        console.error("Start: stream was empty or malformed");
        if (isV2) {
          goToConceptInput();
        } else {
          setScreen("concept_input");
        }
        return;
      }

      const latency = performance.now() - t0;
      setTotalLatency(latency);
      setApiCalls(1);

      setScreen("scene");
      typewrite(dialogComplete, receivedChoices, false);
    } catch (err) {
      console.error("Start error:", err);
      setScreen(isV2 ? "title" : "concept_input");
    } finally {
      setIsLoading(false);
    }
  }, [processStream, typewrite, isV2, sessionId, goToConceptInput]);

  // ==================== PROCESS TURN ====================
  const processTurn = useCallback(async (playerChoice: string) => {
    if (!sessionId || isLoading) return;

    setIsLoading(true);
    setChoices([]);
    const prevNpc = currentNpc;

    try {
      const t0 = performance.now();
      const res = await fetch("/api/game/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, playerChoice }),
      });

      if (!res.ok) {
        console.error("Turn failed:", res.status, await res.text());
        setIsLoading(false);
        return;
      }

      let newEngine: EngineData | null = null;
      let dialogComplete = "";
      let receivedChoices: string[] = [];
      let receivedIsDeduction = false;

      await processStream(
        res,
        (engine) => {
          newEngine = engine;
          setEngineData(engine);
          setCurrentEmotion(engine.emotion);
        },
        (text) => {
          dialogComplete = text;
        },
        (choicesData) => {
          receivedChoices = choicesData.choices;
          receivedIsDeduction = choicesData.is_deduction;
        },
      );

      const latency = performance.now() - t0;
      setTotalLatency((prev) => prev + latency);
      setApiCalls((prev) => prev + 1);

      if (!newEngine) {
        setIsLoading(false);
        return;
      }

      const engine = newEngine as EngineData;
      setTurnCount((t) => t + 1);

      if (engine.memories_loaded.length > 0) {
        setMemoryCards((prev) => {
          const newCards = engine.memories_loaded
            .filter((m) => !prev.some((p) => p.text === m))
            .map((m) => ({
              npc: engine.npc_id,
              text: m,
              scene: engine.scene,
              turn: turnCount + 1,
            }));
          return [...prev, ...newCards];
        });
      }

      const npcChanged = prevNpc !== engine.npc_id;
      setCurrentNpc(engine.npc_id);
      setCurrentScene(engine.scene);
      setPreviousNpc(prevNpc);

      if (npcChanged) {
        sfx?.whoosh();
        sfx?.systemBoot();
        setScreen("system");
        pendingSystemDataRef.current = { dialog: dialogComplete, choices: receivedChoices, isDeduction: receivedIsDeduction };
        systemTimerRef.current = setTimeout(() => {
          advanceFromSystem(dialogComplete, receivedChoices, receivedIsDeduction);
        }, 2500);
      } else {
        setScreen("scene");
        typewrite(dialogComplete, receivedChoices, receivedIsDeduction);
      }
    } catch (err) {
      console.error("Turn error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [sessionId, isLoading, currentNpc, turnCount, processStream, typewrite, advanceFromSystem]);

  // ==================== SUBMIT DEDUCTION ====================
  const submitDeduction = useCallback(async () => {
    if (!sessionId || deductionText.trim().length < 20) return;
    sfx?.submit();
    setIsLoading(true);
    setScreen("loading");

    try {
      const res = await fetch("/api/game/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          playerChoice: deductionText,
          isDeduction: true,
          deductionText: deductionText.trim(),
        }),
      });

      const data = await res.json();
      setDeductionResult(data.data);
      setScreen("ending");
    } catch (err) {
      console.error("Deduction error:", err);
      setScreen("deduction");
    } finally {
      setIsLoading(false);
    }
  }, [sessionId, deductionText]);

  const handleSceneClick = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest(".choice-btn")) return;
    if (isTyping) {
      skipTypewriter();
    }
  }, [isTyping, skipTypewriter]);

  const getScoreColor = (score: number) => {
    if (score > 70) return "var(--success)";
    if (score >= 40) return "var(--accent)";
    return "var(--warning)";
  };

  const getVerdictText = (verdict: string) => {
    switch (verdict) {
      case "case_solved": return "CASE SOLVED";
      case "partially_solved": return "PARTIALLY SOLVED";
      case "case_cold": return "CASE COLD";
      default: return verdict.toUpperCase();
    }
  };

  // Helper: get NPC display name
  const getNpcDisplay = (npcId: string) => {
    if (isV2) return v2NpcDisplay[npcId] || npcId;
    return NPC_DISPLAY[npcId] || npcId;
  };

  // Helper: get scene title
  const getSceneTitle = (sceneId: string) => {
    if (isV2) return v2SceneTitles[sceneId] || sceneId;
    return SCENE_TITLES[sceneId] || sceneId;
  };

  // Helper: get scene BG
  const getSceneBg = (sceneId: string) => {
    if (isV2 && sessionId) {
      // Use the first NPC in this scene as bg source
      const bgNpcId = generatedNpcIds[0] || "";
      return `/api/game/${sessionId}/image/${bgNpcId}`;
    }
    return SCENE_BGS[sceneId] || "/assets/backgrounds/bridge.png";
  };

  // Helper: get NPC portrait
  const getNpcPortrait = (npcId: string) => {
    if (isV2 && sessionId) {
      return `/api/game/${sessionId}/image/${npcId}`;
    }
    return NPC_PORTRAITS[npcId] || "/assets/characters/aria.png";
  };

  return (
    <div className="desktop-layout">
      {/* LEFT PANEL — Info */}
      <div className="info-panel">
        <div className="project-badge">RALPHTHON @SF 2026</div>
        <h1 className="project-title">ECHO</h1>
        <p className="project-subtitle">
          {isV2 && generatedTitle
            ? `${generatedTitle} — ${generatedSubtitle || "A dynamically generated mystery"}`
            : "AI NPCs that remember, react, and share knowledge across conversations. Every word echoes through the crew."}
        </p>

        {/* Architecture Diagram */}
        <div className="arch-diagram" suppressHydrationWarning>
          <div className="arch-title">System Architecture</div>
          <svg className="arch-svg" viewBox="0 0 440 390" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 Z" fill="rgba(224,232,240,0.35)"/>
              </marker>
              <marker id="arrow-accent" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 Z" fill="rgba(123,104,238,0.5)"/>
              </marker>
              <marker id="arrow-green" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 Z" fill="rgba(74,140,92,0.5)"/>
              </marker>
              <marker id="arrow-warning" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 Z" fill="rgba(232,93,74,0.5)"/>
              </marker>
              <filter id="glow-accent">
                <feGaussianBlur stdDeviation="3" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
              <filter id="glow-pipeline">
                <feGaussianBlur stdDeviation="2" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
            </defs>

            {/* Row 1: Generation Pipeline */}
            <rect x="15" y="8" width="410" height="68" rx="10" fill="rgba(123,104,238,0.04)" stroke="rgba(123,104,238,0.2)" strokeWidth="1.5" filter="url(#glow-pipeline)"/>
            <text x="220" y="24" textAnchor="middle" fill="#7b68ee" fontFamily="'Orbitron',sans-serif" fontSize="9" fontWeight="600" letterSpacing="1.5">GENERATION PIPELINE</text>

            {/* 6 pipeline step boxes */}
            <rect x="22" y="32" width="54" height="22" rx="4" fill="rgba(123,104,238,0.1)" stroke="rgba(123,104,238,0.3)" strokeWidth="0.8"/>
            <text x="49" y="46" textAnchor="middle" fill="#c4b5fd" fontFamily="'Space Grotesk',sans-serif" fontSize="7.5" fontWeight="500">Concept</text>
            <line x1="78" y1="43" x2="87" y2="43" stroke="rgba(224,232,240,0.25)" strokeWidth="0.8" markerEnd="url(#arrow)"/>

            <rect x="89" y="32" width="48" height="22" rx="4" fill="rgba(74,111,165,0.12)" stroke="rgba(74,111,165,0.3)" strokeWidth="0.8"/>
            <text x="113" y="46" textAnchor="middle" fill="#7fb8e8" fontFamily="'Space Grotesk',sans-serif" fontSize="7.5" fontWeight="500">World</text>
            <line x1="139" y1="43" x2="148" y2="43" stroke="rgba(224,232,240,0.25)" strokeWidth="0.8" markerEnd="url(#arrow)"/>

            <rect x="150" y="32" width="44" height="22" rx="4" fill="rgba(232,93,74,0.1)" stroke="rgba(232,93,74,0.3)" strokeWidth="0.8"/>
            <text x="172" y="46" textAnchor="middle" fill="#e87b6a" fontFamily="'Space Grotesk',sans-serif" fontSize="7.5" fontWeight="500">NPCs</text>
            <line x1="196" y1="43" x2="205" y2="43" stroke="rgba(224,232,240,0.25)" strokeWidth="0.8" markerEnd="url(#arrow)"/>

            <rect x="207" y="32" width="56" height="22" rx="4" fill="rgba(232,93,74,0.1)" stroke="rgba(232,93,74,0.25)" strokeWidth="0.8"/>
            <text x="235" y="46" textAnchor="middle" fill="#e87b6a" fontFamily="'Space Grotesk',sans-serif" fontSize="7.5" fontWeight="500">Evidence</text>
            <line x1="265" y1="43" x2="274" y2="43" stroke="rgba(224,232,240,0.25)" strokeWidth="0.8" markerEnd="url(#arrow)"/>

            <rect x="276" y="32" width="50" height="22" rx="4" fill="rgba(74,140,92,0.1)" stroke="rgba(74,140,92,0.3)" strokeWidth="0.8"/>
            <text x="301" y="46" textAnchor="middle" fill="#6aad7c" fontFamily="'Space Grotesk',sans-serif" fontSize="7.5" fontWeight="500">Scenes</text>
            <line x1="328" y1="43" x2="337" y2="43" stroke="rgba(224,232,240,0.25)" strokeWidth="0.8" markerEnd="url(#arrow)"/>

            <rect x="339" y="32" width="78" height="22" rx="4" fill="rgba(74,140,92,0.1)" stroke="rgba(74,140,92,0.25)" strokeWidth="0.8"/>
            <text x="378" y="46" textAnchor="middle" fill="#6aad7c" fontFamily="'Space Grotesk',sans-serif" fontSize="7.5" fontWeight="500">Score + Images</text>

            <text x="220" y="66" textAnchor="middle" fill="rgba(224,232,240,0.3)" fontFamily="'JetBrains Mono',monospace" fontSize="7">GPT-4o Structured Outputs + DALL-E 3</text>

            {/* Arrow from pipeline down to game engine */}
            <line x1="220" y1="76" x2="220" y2="96" stroke="rgba(123,104,238,0.3)" strokeWidth="1" markerEnd="url(#arrow-accent)"/>

            {/* Row 2: Game Engine */}
            <rect x="10" y="100" width="105" height="36" rx="8" fill="rgba(123,104,238,0.08)" stroke="rgba(123,104,238,0.25)" strokeWidth="1"/>
            <text x="62" y="123" textAnchor="middle" fill="#c4b5fd" fontFamily="'Space Grotesk',sans-serif" fontSize="11" fontWeight="500">Player Choice</text>

            <line x1="118" y1="118" x2="152" y2="118" stroke="rgba(224,232,240,0.3)" strokeWidth="1" markerEnd="url(#arrow)"/>

            <rect x="155" y="94" width="120" height="48" rx="10" fill="rgba(74,111,165,0.12)" stroke="rgba(123,104,238,0.4)" strokeWidth="1.5" filter="url(#glow-accent)"/>
            <text x="215" y="115" textAnchor="middle" fill="#7fb8e8" fontFamily="'Orbitron',sans-serif" fontSize="10" fontWeight="600">GAME ENGINE</text>
            <text x="215" y="130" textAnchor="middle" fill="rgba(224,232,240,0.4)" fontFamily="'JetBrains Mono',monospace" fontSize="8">SSE Streaming</text>

            <line x1="278" y1="118" x2="312" y2="118" stroke="rgba(224,232,240,0.3)" strokeWidth="1" markerEnd="url(#arrow)"/>

            <rect x="315" y="100" width="95" height="36" rx="8" fill="rgba(123,104,238,0.08)" stroke="rgba(123,104,238,0.25)" strokeWidth="1"/>
            <text x="362" y="115" textAnchor="middle" fill="#c4b5fd" fontFamily="'Space Grotesk',sans-serif" fontSize="10" fontWeight="500">Story Graph</text>
            <text x="362" y="127" textAnchor="middle" fill="rgba(224,232,240,0.35)" fontFamily="'JetBrains Mono',monospace" fontSize="7">{isV2 ? `${genSceneCount} dynamic` : "5 scenes"}</text>

            {/* Arrows from Game Engine to NPCs */}
            <line x1="180" y1="142" x2="62" y2="200" stroke="rgba(123,104,238,0.3)" strokeWidth="1" markerEnd="url(#arrow-accent)"/>
            <line x1="200" y1="142" x2="165" y2="200" stroke="rgba(123,104,238,0.3)" strokeWidth="1" markerEnd="url(#arrow-accent)"/>
            <line x1="230" y1="142" x2="268" y2="200" stroke="rgba(123,104,238,0.3)" strokeWidth="1" markerEnd="url(#arrow-accent)"/>
            <line x1="250" y1="142" x2="371" y2="200" stroke="rgba(123,104,238,0.3)" strokeWidth="1" markerEnd="url(#arrow-accent)"/>

            {/* Row 3: NPC Cards (4 cards) */}
            <rect x="10" y="204" width="100" height="44" rx="8" fill="rgba(123,104,238,0.06)" stroke="rgba(123,104,238,0.2)" strokeWidth="1"/>
            <circle cx="32" cy="226" r="10" fill="rgba(123,104,238,0.15)" stroke="rgba(123,104,238,0.3)" strokeWidth="1"/>
            <text x="72" y="222" textAnchor="middle" fill="#e0e8f0" fontFamily="'Space Grotesk',sans-serif" fontSize="9" fontWeight="600">{isV2 ? (generatedNpcNames[0] || "NPC 1") : "ARIA"}</text>
            <text x="72" y="235" textAnchor="middle" fill="rgba(224,232,240,0.4)" fontFamily="'JetBrains Mono',monospace" fontSize="7">{isV2 ? "Narrator" : "Ship AI"}</text>

            <rect x="116" y="204" width="100" height="44" rx="8" fill="rgba(232,93,74,0.06)" stroke="rgba(232,93,74,0.2)" strokeWidth="1"/>
            <circle cx="138" cy="226" r="10" fill="rgba(232,93,74,0.15)" stroke="rgba(232,93,74,0.3)" strokeWidth="1"/>
            <text x="178" y="222" textAnchor="middle" fill="#e0e8f0" fontFamily="'Space Grotesk',sans-serif" fontSize="9" fontWeight="600">{isV2 ? (generatedNpcNames[1] || "NPC 2") : "Jake"}</text>
            <text x="178" y="235" textAnchor="middle" fill="rgba(224,232,240,0.4)" fontFamily="'JetBrains Mono',monospace" fontSize="7">{isV2 ? "Suspect" : "Crew"}</text>

            <rect x="222" y="204" width="100" height="44" rx="8" fill="rgba(74,140,92,0.06)" stroke="rgba(74,140,92,0.2)" strokeWidth="1"/>
            <circle cx="244" cy="226" r="10" fill="rgba(74,140,92,0.15)" stroke="rgba(74,140,92,0.3)" strokeWidth="1"/>
            <text x="284" y="222" textAnchor="middle" fill="#e0e8f0" fontFamily="'Space Grotesk',sans-serif" fontSize="9" fontWeight="600">{isV2 ? (generatedNpcNames[2] || "NPC 3") : "Dr. Yuna"}</text>
            <text x="284" y="235" textAnchor="middle" fill="rgba(224,232,240,0.4)" fontFamily="'JetBrains Mono',monospace" fontSize="7">{isV2 ? "Suspect" : "Medic"}</text>

            <rect x="328" y="204" width="100" height="44" rx="8" fill="rgba(218,165,32,0.06)" stroke="rgba(218,165,32,0.2)" strokeWidth="1"/>
            <circle cx="350" cy="226" r="10" fill="rgba(218,165,32,0.15)" stroke="rgba(218,165,32,0.3)" strokeWidth="1"/>
            <text x="390" y="222" textAnchor="middle" fill="#e0e8f0" fontFamily="'Space Grotesk',sans-serif" fontSize="9" fontWeight="600">{isV2 ? (generatedNpcNames[3] || "NPC 4") : "Kira"}</text>
            <text x="390" y="235" textAnchor="middle" fill="rgba(224,232,240,0.4)" fontFamily="'JetBrains Mono',monospace" fontSize="7">{isV2 ? "Suspect" : "Engineer"}</text>

            {/* Arrows from NPCs to data layer */}
            <line x1="60" y1="248" x2="60" y2="278" stroke="rgba(74,140,92,0.3)" strokeWidth="1" markerEnd="url(#arrow-green)"/>
            <line x1="166" y1="248" x2="166" y2="278" stroke="rgba(232,93,74,0.3)" strokeWidth="1" markerEnd="url(#arrow-warning)"/>
            <line x1="272" y1="248" x2="272" y2="278" stroke="rgba(74,140,92,0.3)" strokeWidth="1" markerEnd="url(#arrow-green)"/>
            <line x1="378" y1="248" x2="378" y2="278" stroke="rgba(218,165,32,0.3)" strokeWidth="1" markerEnd="url(#arrow)"/>

            {/* Row 4: Evidence Chain + Shared Memory (side by side) */}
            <rect x="20" y="282" width="190" height="44" rx="8" fill="rgba(232,93,74,0.06)" stroke="rgba(232,93,74,0.2)" strokeWidth="1"/>
            <text x="115" y="300" textAnchor="middle" fill="#e87b6a" fontFamily="'Orbitron',sans-serif" fontSize="9" fontWeight="500">EVIDENCE CHAIN</text>
            <text x="115" y="314" textAnchor="middle" fill="rgba(232,93,74,0.5)" fontFamily="'JetBrains Mono',monospace" fontSize="7">Smoking Gun · Red Herrings · Timeline</text>

            <rect x="220" y="282" width="190" height="44" rx="8" fill="rgba(74,140,92,0.06)" stroke="rgba(74,140,92,0.2)" strokeWidth="1"/>
            <text x="315" y="300" textAnchor="middle" fill="#6aad7c" fontFamily="'Orbitron',sans-serif" fontSize="9" fontWeight="500">SHARED MEMORY</text>
            <text x="315" y="314" textAnchor="middle" fill="rgba(106,173,124,0.5)" fontFamily="'JetBrains Mono',monospace" fontSize="7">Cross-NPC Knowledge · Accomplice Proof</text>

            {/* Bidirectional link between evidence and memory */}
            <line x1="210" y1="298" x2="220" y2="298" stroke="rgba(224,232,240,0.15)" strokeWidth="1.5" strokeDasharray="3,2"/>
            <line x1="210" y1="308" x2="220" y2="308" stroke="rgba(224,232,240,0.15)" strokeWidth="1.5" strokeDasharray="3,2"/>

            {/* Row 5: Scoring + Streaming badges */}
            <rect x="95" y="338" width="100" height="22" rx="6" fill="rgba(123,104,238,0.06)" stroke="rgba(123,104,238,0.15)" strokeWidth="0.8"/>
            <text x="145" y="353" textAnchor="middle" fill="rgba(123,104,238,0.6)" fontFamily="'JetBrains Mono',monospace" fontSize="7.5">AI Scoring 0-100</text>

            <rect x="205" y="338" width="130" height="22" rx="6" fill="rgba(74,111,165,0.06)" stroke="rgba(74,111,165,0.15)" strokeWidth="0.8"/>
            <text x="270" y="353" textAnchor="middle" fill="rgba(127,184,232,0.6)" fontFamily="'JetBrains Mono',monospace" fontSize="7.5">DALL-E 3 Scene Art</text>

            {/* Tech stack watermark */}
            <text x="220" y="380" textAnchor="middle" fill="rgba(224,232,240,0.2)" fontFamily="'JetBrains Mono',monospace" fontSize="8">Next.js + Vercel + OpenAI GPT-4o + DALL-E 3</text>
          </svg>
        </div>

        {/* Features */}
        <div className="features">
          <div className="feature">
            <div className="feature-icon green">&#9733;</div>
            <div className="feature-text">
              <strong>Cross-NPC Shared Memory</strong>
              <span>Accomplice NPCs use shared memory to coordinate lies, but their slip-ups become evidence</span>
            </div>
          </div>
          <div className="feature">
            <div className="feature-icon purple">&#9878;</div>
            <div className="feature-text">
              <strong>{isV2 ? "Dynamic Mystery Generation" : "Accomplice AI System"}</strong>
              <span>{isV2 ? "Type any concept — AI generates unique NPCs, evidence chains, and scoring rubrics" : "Two NPCs share secret directives to protect each other, creating believable deception"}</span>
            </div>
          </div>
          <div className="feature">
            <div className="feature-icon blue">&#9670;</div>
            <div className="feature-text">
              <strong>AI-Scored Deduction</strong>
              <span>Free-text theory input scored by AI against {isV2 ? "dynamic" : ""} rubric via Structured Outputs (0-100)</span>
            </div>
          </div>
          <div className="feature">
            <div className="feature-icon purple">&#9836;</div>
            <div className="feature-text">
              <strong>Synthesized Audio</strong>
              <span>Real-time sound effects generated via Web Audio API oscillator synthesis</span>
            </div>
          </div>
          <div className="feature">
            <div className="feature-icon blue">&#9786;</div>
            <div className="feature-text">
              <strong>Emotional AI</strong>
              <span>NPC portraits react dynamically to conversation tone with shake, glow, and filter effects</span>
            </div>
          </div>
        </div>

        {/* Pipeline */}
        <div className="pipeline-section">
          <div className="pipeline-title">AI Development Pipeline</div>
          <div className="pipeline-subtitle">Zero-intervention autonomous coding from spec to deployment</div>
          <div className="pipeline-flow">
            <div className="pipeline-step">
              <div className="pipeline-step-number">01</div>
              <div className="pipeline-step-content">
                <strong>Specification-First Design</strong>
                <span>Single YAML defines game logic, NPC personas, API schema, design system, and execution rules</span>
              </div>
            </div>
            <div className="pipeline-step">
              <div className="pipeline-step-number">02</div>
              <div className="pipeline-step-content">
                <strong>Time-Aware Execution</strong>
                <span>Auto-tracks elapsed time per phase. Adds bonus features or cuts scope within 3-hour budget</span>
              </div>
            </div>
            <div className="pipeline-step">
              <div className="pipeline-step-number">03</div>
              <div className="pipeline-step-content">
                <strong>Playwright E2E QA</strong>
                <span>Browser plays full game automatically. Screenshots every scene. Self-heals on failure</span>
              </div>
            </div>
          </div>
          <div className="pipeline-stat">
            <span className="pipeline-stat-value">1</span>
            <span className="pipeline-stat-label">prompt to ship</span>
          </div>
        </div>
      </div>

      {/* RIGHT PANEL — Phone Demo */}
      <div className="demo-panel">
        <div className="phone-frame">
          <div className="phone-notch"></div>
          <div className="phone-screen">

            {/* CONCEPT INPUT SCREEN (V2 entry point) */}
            <div className={`screen title-screen ${screen === "concept_input" ? "active" : ""}`}>
              <div className="game-logo">ECHO</div>
              <div style={{
                fontFamily: "'Space Grotesk', sans-serif",
                fontSize: 12,
                color: "var(--text-muted)",
                marginBottom: 24,
                letterSpacing: 1,
              }}>GENERATOR</div>
              <h2 style={{
                fontFamily: "'Orbitron', sans-serif",
                fontSize: 16,
                fontWeight: 600,
                marginBottom: 16,
              }}>Create your mystery</h2>
              <textarea
                className="deduction-textarea"
                style={{
                  minHeight: 100,
                  maxHeight: 120,
                  marginBottom: 12,
                  fontSize: 13,
                  borderColor: concept.length >= 10 ? "var(--accent)" : "var(--border)",
                }}
                placeholder={PLACEHOLDER_CONCEPTS[placeholderIdx]}
                value={concept}
                onChange={(e) => setConcept(e.target.value)}
              />
              <button
                className="start-btn"
                style={{
                  width: "100%",
                  fontSize: 13,
                  opacity: concept.trim().length >= 10 ? 1 : 0.3,
                  cursor: concept.trim().length >= 10 ? "pointer" : "not-allowed",
                }}
                disabled={concept.trim().length < 10 || isGenerating}
                onClick={generateMystery}
              >
                GENERATE MYSTERY
              </button>
              <div style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 9,
                color: "var(--text-muted)",
                marginTop: 12,
                textAlign: "center",
              }}>
                {demoMode ? "DEMO MODE — short game (~10 turns)" : "The AI will create a unique detective story from your concept"}
              </div>
            </div>

            {/* GENERATION LOADING SCREEN */}
            <div className={`screen title-screen ${screen === "generation_loading" ? "active" : ""}`} style={{ justifyContent: "flex-start", paddingTop: 40 }}>
              <div className="game-logo">ECHO</div>
              {generatedTitle && (
                <h1 className="game-title" style={{ fontSize: 20, marginBottom: 4 }}>{generatedTitle}</h1>
              )}
              {generatedSubtitle && (
                <p className="game-subtitle" style={{ marginBottom: 20, fontSize: 11 }}>{generatedSubtitle}</p>
              )}

              {/* Progress bar */}
              <div style={{ width: "100%", marginBottom: 16 }}>
                <div style={{ display: "flex", gap: 4 }}>
                  {GENERATION_STEPS.map((gs, i) => {
                    const step = genSteps.find((s) => s.step === gs.key);
                    const status = step?.status || "pending";
                    return (
                      <div key={gs.key} style={{ flex: 1, textAlign: "center" }}>
                        <div style={{
                          height: 4,
                          borderRadius: 2,
                          background: status === "done"
                            ? "var(--success)"
                            : status === "in_progress"
                              ? "var(--accent)"
                              : "rgba(255,255,255,0.1)",
                          transition: "background 0.3s",
                          animation: status === "in_progress" ? "blink 1s infinite" : "none",
                        }} />
                        <div style={{
                          fontFamily: "'JetBrains Mono', monospace",
                          fontSize: 8,
                          marginTop: 4,
                          color: status === "done" ? "var(--success)" : status === "in_progress" ? "var(--accent)" : "var(--text-muted)",
                        }}>
                          {status === "done" ? "\u2713" : status === "in_progress" ? "\u25CF" : ""} {gs.label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Current step message */}
              {genSteps.find((s) => s.status === "in_progress") && (
                <div style={{
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: 12,
                  color: "var(--text-light)",
                  marginBottom: 16,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}>
                  <div className="loading-spinner" style={{ width: 16, height: 16 }} />
                  {genSteps.find((s) => s.status === "in_progress")?.message || "Processing..."}
                </div>
              )}

              {/* NPC cards */}
              {generatedNpcNames.length > 0 && (
                <div style={{ width: "100%", marginBottom: 16 }}>
                  <div style={{
                    fontFamily: "'Orbitron', sans-serif",
                    fontSize: 9,
                    color: "var(--accent)",
                    letterSpacing: 1,
                    marginBottom: 8,
                  }}>CHARACTERS</div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {generatedNpcNames.map((name, i) => (
                      <div key={i} style={{
                        background: "var(--card-bg)",
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        padding: "8px 12px",
                        fontFamily: "'Space Grotesk', sans-serif",
                        fontSize: 11,
                        color: "var(--text-light)",
                        animation: `fadeInUp 0.4s ease ${i * 0.15}s both`,
                      }}>
                        {name}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Elapsed time */}
              <div style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 10,
                color: "var(--text-muted)",
                marginTop: "auto",
              }}>
                {genElapsed}s elapsed
              </div>

              <div className="scan-line" />
            </div>

            {/* TITLE SCREEN */}
            <div className={`screen title-screen ${screen === "title" ? "active" : ""}`}>
              <div className="game-logo">ECHO</div>
              <div className="hologram-ring">
                {isV2 && sessionId && generatedNpcIds[0] ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={`/api/game/${sessionId}/image/${generatedNpcIds[0]}`}
                    alt="Narrator"
                    style={{ width: 100, height: 100, objectFit: "cover", borderRadius: "50%", opacity: 0.85 }}
                  />
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src="/assets/characters/aria.png"
                    alt="ARIA"
                    style={{ width: 100, height: 100, objectFit: "cover", borderRadius: "50%", opacity: 0.85 }}
                  />
                )}
              </div>
              <h1 className="game-title">{isV2 ? (generatedTitle || "ECHO") : "ECLIPSE"}</h1>
              <p className="game-subtitle">
                {isV2
                  ? (generatedSubtitle || "A dynamically generated mystery.")
                  : <>A mystery aboard the ISS Meridian.<br />Someone is lying. The ship remembers.</>}
              </p>
              {isV2 && (
                <div style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 9,
                  color: "var(--text-muted)",
                  marginBottom: 8,
                }}>
                  {generatedNpcNames.length} characters &bull; {genSceneCount} scenes &bull; AI-generated mystery
                </div>
              )}
              <button className="start-btn" onClick={startGame}>
                BEGIN INVESTIGATION
              </button>
            </div>

            {/* LOADING SCREEN */}
            <div className={`screen title-screen ${screen === "loading" ? "active" : ""}`}>
              <div className="game-logo">ECHO</div>
              <div style={{ marginBottom: 24 }}>
                <div className="loading-spinner" />
              </div>
              <p className="game-subtitle">Initializing investigation...</p>
            </div>

            {/* SCENE SCREEN (VN) */}
            <div
              className={`screen scene-screen ${screen === "scene" ? "active" : ""}`}
              onClick={handleSceneClick}
            >
              <div className="scene-bg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="scene-bg-img" src={getSceneBg(currentScene)} alt="BG" />
                <div className="scene-bg-overlay" />
              </div>

              <div className="scan-line" />

              <div className="scene-header">
                <div className="scene-tag">{getSceneTitle(currentScene)}</div>
              </div>

              <div className="npc-portrait-area">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="npc-portrait-img" src={getNpcPortrait(currentNpc)} alt="NPC" />
              </div>

              <div className="dialog-box">
                <div className="dialog-speaker">{getNpcDisplay(currentNpc)}</div>
                <div className="dialog-text">
                  {dialogText}
                  {isTyping && <span className="typing-cursor" />}
                </div>
                {choices.length > 0 && !isDeduction && (
                  <div className="choices">
                    {choices.map((choice, i) => (
                      <button
                        key={i}
                        className="choice-btn"
                        onClick={(e) => { e.stopPropagation(); sfx?.click(); processTurn(choice); }}
                        disabled={isLoading}
                      >
                        {choices.length > 1 && (
                          <span className="choice-label">{String.fromCharCode(65 + i)}</span>
                        )}
                        <span>{choice}</span>
                      </button>
                    ))}
                  </div>
                )}
                {!isTyping && choices.length === 0 && !isLoading && (
                  <div style={{
                    textAlign: "center",
                    fontSize: 10,
                    color: "var(--text-muted)",
                    marginTop: 8,
                    animation: "blink 1.5s infinite",
                  }}>
                    Tap anywhere to continue...
                  </div>
                )}
                {isLoading && (
                  <div style={{ textAlign: "center", marginTop: 8 }}>
                    <div className="loading-spinner" />
                  </div>
                )}
              </div>
            </div>

            {/* SYSTEM/ENGINE SCREEN */}
            <div
              className={`screen system-screen ${screen === "system" ? "active" : ""}`}
              onClick={handleSystemClick}
            >
              <div className="sys-header">
                <div className="sys-logo">ECHO ENGINE</div>
                <div className="sys-status">Processing...</div>
              </div>
              <div className="sys-content">
                {engineData && (
                  <>
                    <div className="sys-section" key={`npc-${engineData.npc_id}-${Date.now()}`}>
                      <div className="sys-label">&#9656; Routing to NPC</div>
                      <div className="sys-value">{getNpcDisplay(engineData.npc_id)}</div>
                    </div>
                    <div className="sys-section" key={`mem-${engineData.npc_id}-${Date.now()}`}>
                      <div className="sys-label">&#9656; Loading Shared Memories</div>
                      <div className="sys-memories">
                        {engineData.memories_loaded.length > 0 ? (
                          engineData.memories_loaded.map((m, i) => (
                            <div key={i} className="sys-memory-item">&bull; {m}</div>
                          ))
                        ) : (
                          <div className="sys-memory-item">&bull; Initializing session data...</div>
                        )}
                      </div>
                    </div>
                    <div className="sys-section" key={`graph-${engineData.scene}-${Date.now()}`}>
                      <div className="sys-label">&#9656; Story Graph Transition</div>
                      <div className="sys-graph">
                        <span className="sys-node">
                          {getSceneTitle(engineData.previous_scene || "scene-1")}
                        </span>
                        <span className="sys-arrow-icon">&rarr;</span>
                        <span className="sys-node">
                          {getSceneTitle(engineData.scene)}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
              <div className="sys-skip" style={{ animation: "blink 1.5s infinite" }}>
                tap to continue
              </div>
            </div>

            {/* DEDUCTION SCREEN */}
            <div className={`screen scene-screen ${screen === "deduction" ? "active" : ""}`}>
              <div className="scene-bg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="scene-bg-img" src={isV2 && sessionId && generatedNpcIds[0] ? `/api/game/${sessionId}/image/${generatedNpcIds[0]}` : "/assets/backgrounds/bridge.png"} alt="BG" />
                <div className="scene-bg-overlay" style={{
                  background: "linear-gradient(180deg, rgba(10,15,26,0.5) 0%, rgba(10,15,26,0.85) 50%, rgba(10,15,26,0.98) 100%)",
                }} />
              </div>

              <div className="scene-header">
                <div className="scene-tag">The Deduction</div>
                <div className="turn-counter" style={{ color: "var(--accent)" }}>SUBMIT YOUR THEORY</div>
              </div>

              <div className="npc-portrait-area">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="npc-portrait-img" src={isV2 && sessionId && generatedNpcIds[0] ? `/api/game/${sessionId}/image/${generatedNpcIds[0]}` : "/assets/characters/aria.png"} alt="Narrator" />
              </div>

              <div className="dialog-box" style={{ minHeight: 280, paddingTop: 16 }}>
                <div className="dialog-speaker">{isV2 ? (generatedNpcNames[0] || "Narrator") : "ARIA \u2014 Ship AI"}</div>
                <div className="dialog-text" style={{ marginBottom: 12, fontSize: "11.5px" }}>
                  All evidence compiled. Who is responsible, and why do you think so? State your full theory.
                </div>
                <textarea
                  className="deduction-textarea"
                  placeholder="State your theory... Who did it? Were they working alone? What evidence supports your conclusion?"
                  value={deductionText}
                  onChange={(e) => setDeductionText(e.target.value)}
                />
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                  <span style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 9,
                    color: deductionText.trim().length >= 20 ? "var(--success)" : "var(--text-muted)",
                  }}>
                    {deductionText.trim().length < 20
                      ? `${20 - deductionText.trim().length} more characters needed`
                      : `${deductionText.trim().length} characters`}
                  </span>
                  <button
                    className="deduction-btn"
                    disabled={deductionText.trim().length < 20 || isLoading}
                    onClick={submitDeduction}
                  >
                    SUBMIT DEDUCTION
                  </button>
                </div>
              </div>
            </div>

            {/* MEMORY PROOF SCREEN */}
            <div className={`screen memory-screen ${screen === "memory" ? "active" : ""}`}>
              <div style={{ textAlign: "center", marginBottom: 24 }}>
                <h3 style={{
                  fontFamily: "'Orbitron', sans-serif",
                  fontSize: 11,
                  letterSpacing: 2,
                  textTransform: "uppercase",
                  color: "var(--accent)",
                  marginBottom: 8,
                }}>Cross-NPC Memory</h3>
                <h2 style={{ fontSize: 18, fontWeight: 700 }}>Knowledge Transfer Proof</h2>
              </div>

              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 16, overflowY: "auto" }}>
                {memoryCards.slice(0, 2).map((card, i) => (
                  <div key={i} className="memory-card">
                    <div className="memory-card-header">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="memory-card-avatar-img" src={getNpcPortrait(card.npc)} alt={card.npc} />
                      <div className="memory-card-name">{getNpcDisplay(card.npc)} ({card.scene})</div>
                      <div className="memory-card-scene">Turn {card.turn}</div>
                    </div>
                    <div className="memory-card-text">{card.text}</div>
                  </div>
                ))}

                {memoryCards.length >= 2 && (
                  <>
                    <div className="memory-arrow">&darr;</div>
                    <div className="memory-label">Shared Memory Layer</div>
                    <div className="memory-arrow">&darr;</div>
                  </>
                )}

                <div style={{ marginTop: "auto", paddingTop: 16 }}>
                  <button
                    className="start-btn"
                    style={{ width: "100%", fontSize: 13, padding: "12px" }}
                    onClick={() => setScreen("deduction")}
                  >
                    Submit Your Theory
                  </button>
                </div>
              </div>
            </div>

            {/* ENDING / INVESTIGATION REPORT */}
            <div className={`screen ending-screen ${screen === "ending" ? "active" : ""}`}>
              <div className="ending-scroll-inner">
                <div style={{ textAlign: "center", marginBottom: 16 }}>
                  <div className="ending-icon">
                    {deductionResult && deductionResult.score > 70 ? (
                      <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" style={{ color: "var(--success)" }}>
                        <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(74,140,92,0.25)" strokeWidth="2"/>
                        <circle cx="50" cy="50" r="38" fill="none" stroke="rgba(74,140,92,0.4)" strokeWidth="1.5" strokeDasharray="4 4">
                          <animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="20s" repeatCount="indefinite"/>
                        </circle>
                        <circle cx="50" cy="50" r="30" fill="rgba(74,140,92,0.08)"/>
                        <path d="M36 50 L46 60 L64 40" fill="none" stroke="#6aad7c" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    ) : (
                      <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" style={{ color: deductionResult ? getScoreColor(deductionResult.score) : "var(--warning)" }}>
                        <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(232,93,74,0.2)" strokeWidth="2"/>
                        <circle cx="50" cy="50" r="38" fill="none" stroke="rgba(232,93,74,0.35)" strokeWidth="1.5" strokeDasharray="4 4">
                          <animateTransform attributeName="transform" type="rotate" from="0 50 50" to="-360 50 50" dur="20s" repeatCount="indefinite"/>
                        </circle>
                        <path d="M50 20 L78 72 L22 72 Z" fill="none" stroke="rgba(232,93,74,0.3)" strokeWidth="1.5"/>
                        <line x1="50" y1="38" x2="50" y2="55" stroke="#e85d4a" strokeWidth="3" strokeLinecap="round"/>
                        <circle cx="50" cy="63" r="2" fill="#e85d4a"/>
                      </svg>
                    )}
                  </div>
                  <h2 style={{
                    fontFamily: "'Orbitron', sans-serif",
                    fontSize: 22,
                    fontWeight: 700,
                    marginBottom: 8,
                  }}>INVESTIGATION REPORT</h2>
                  {deductionResult && (
                    <div style={{
                      fontFamily: "'Orbitron', sans-serif",
                      fontSize: 11,
                      letterSpacing: 2,
                      marginBottom: 8,
                      color: getScoreColor(deductionResult.score),
                    }}>
                      {getVerdictText(deductionResult.verdict)}
                    </div>
                  )}
                </div>

                {deductionResult && (
                  <>
                    <div style={{ textAlign: "center", marginBottom: 16 }}>
                      <div style={{
                        fontFamily: "'Orbitron', sans-serif",
                        fontSize: 48,
                        fontWeight: 700,
                        color: getScoreColor(deductionResult.score),
                      }}>
                        {deductionResult.score}
                      </div>
                      <div style={{
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: 9,
                        color: "var(--text-muted)",
                        textTransform: "uppercase",
                        letterSpacing: 1,
                      }}>Deduction Score</div>
                    </div>

                    <div style={{
                      background: "var(--card-bg)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      padding: "10px 12px",
                      fontFamily: "'Space Grotesk', sans-serif",
                      fontSize: 11,
                      fontStyle: "italic",
                      color: "var(--text-muted)",
                      lineHeight: 1.5,
                      marginBottom: 14,
                    }}>
                      &ldquo;{deductionText}&rdquo;
                    </div>

                    <div style={{ marginBottom: 14 }}>
                      <div style={{
                        fontFamily: "'Orbitron', sans-serif",
                        fontSize: 10,
                        color: "var(--accent)",
                        letterSpacing: 1,
                        marginBottom: 8,
                      }}>EVIDENCE ANALYSIS</div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        {deductionResult.evidence_found.map((ev, i) => (
                          <div key={i} className={`evidence-item ${ev.found ? "found" : "missed"}`}>
                            <span className="evidence-check">{ev.found ? "\u2713" : "\u2717"}</span>
                            {ev.criteria}
                            <span className="evidence-pts">{ev.found ? `+${ev.points}` : "+0"}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div style={{
                      background: "rgba(74,140,92,0.06)",
                      border: "1px solid rgba(74,140,92,0.2)",
                      borderRadius: 8,
                      padding: "10px 12px",
                      marginBottom: 14,
                    }}>
                      <div style={{
                        fontFamily: "'Orbitron', sans-serif",
                        fontSize: 9,
                        color: "var(--success)",
                        letterSpacing: 1,
                        marginBottom: 6,
                      }}>THE TRUTH</div>
                      <div style={{
                        fontFamily: "'Space Grotesk', sans-serif",
                        fontSize: 11,
                        color: "var(--text-light)",
                        lineHeight: 1.5,
                      }}>
                        {deductionResult.truth_summary}
                      </div>
                    </div>

                    {deductionResult.player_insight && (
                      <div style={{
                        fontFamily: "'Space Grotesk', sans-serif",
                        fontSize: 11,
                        color: "var(--text-muted)",
                        fontStyle: "italic",
                        marginBottom: 14,
                        textAlign: "center",
                      }}>
                        {deductionResult.player_insight}
                      </div>
                    )}

                    <div className="ending-stats">
                      <div className="stat-card">
                        <div className="stat-value">{turnCount}</div>
                        <div className="stat-label">Turns</div>
                      </div>
                      <div className="stat-card">
                        <div className="stat-value">{isV2 ? generatedNpcNames.length : 3}</div>
                        <div className="stat-label">NPCs Met</div>
                      </div>
                      <div className="stat-card">
                        <div className="stat-value">
                          {deductionResult.evidence_found.filter((e) => e.found).length}/{deductionResult.evidence_found.length}
                        </div>
                        <div className="stat-label">Evidence</div>
                      </div>
                      <div className="stat-card">
                        <div className="stat-value">{apiCalls > 0 ? `${(totalLatency / apiCalls / 1000).toFixed(1)}s` : "\u2014"}</div>
                        <div className="stat-label">Avg Response</div>
                      </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <button
                        className="start-btn"
                        style={{ fontSize: 13, padding: "12px 36px", width: "100%" }}
                        onClick={goToConceptInput}
                      >
                        Play Again
                      </button>
                      {isV2 && (
                        <button
                          className="start-btn"
                          style={{
                            fontSize: 11,
                            padding: "10px 36px",
                            width: "100%",
                            background: "var(--card-bg)",
                            border: "1px solid var(--border)",
                            boxShadow: "none",
                          }}
                          onClick={replaySameMystery}
                        >
                          Replay Same Mystery
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
