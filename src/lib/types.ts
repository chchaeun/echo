// NPC instance
export interface NPC {
  id: string;
  name: string;
  role: string;
  personality: string;
  secretDirective?: string;
  voiceStyle: string;
  emotionalState: {
    mood: string;
    intensity: number;
  };
}

// Memory entry for shared memory layer
export interface MemoryEntry {
  sourceNpc: string;
  content: string;
  turnNumber: number;
  timestamp: string;
  tags: string[];
}

// Scene in the story graph
export interface Scene {
  id: string;
  title: string;
  description: string;
  availableNpcs: string[];
  transitions: Record<string, string>;
  isBranching?: boolean;
  isDeduction?: boolean;
  ending?: string;
}

// Game Engine structured output
export interface GameEngineDecision {
  target_npc: string;
  dialog: string;
  emotion: string;
  choices: string[];
  new_memory: string | null;
  scene_transition: string | null;
  evidence_hint?: string | null;
}

// Deduction scoring structured output
export interface DeductionScoring {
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
}

// Single conversation turn
export interface ConversationTurn {
  playerChoice: string;
  routedNpcId: string;
  npcResponse: string;
  choicesOffered: string[];
  turnNumber: number;
  sceneId: string;
}

// Full game session state (in-memory)
export interface GameSession {
  sessionId: string;
  currentScene: string;
  turnCount: number;
  conversationHistory: ConversationTurn[];
  sharedMemories: MemoryEntry[];
  endingPath: string | null;
  // v2 fields
  isV2?: boolean;
  concept?: string;
  generatedWorld?: GeneratedWorld;
  generatedNpcs?: GeneratedNPC[];
  evidenceChain?: EvidenceChain;
  generatedScenes?: GeneratedScene[];
  scoringRubric?: ScoringRubric;
  sceneImages?: Map<string, string>; // npc_id -> base64 data URL
  imageGenerationDone?: boolean;
  generationTimeMsText?: number; // steps 1-5 time
  generationTimeMsTotal?: number; // all steps time
  createdAt?: number; // timestamp for auto-expire
  demoMode?: boolean; // demo mode: force deduction at 10 turns
}

// ─────────────────────────────────────────────
// V2 GENERATION TYPES
// ─────────────────────────────────────────────

export interface GeneratedWorld {
  title: string;
  subtitle: string;
  setting: string;
  era: string;
  crime: string;
  victim: {
    name: string;
    role: string;
    description: string;
  };
  theme_colors: ThemeColors;
}

export interface ThemeColors {
  primary: string;
  accent: string;
  bg_dark: string;
  bg_panel: string;
  warning: string;
  success: string;
}

export interface GeneratedNPC {
  id: string;
  name: string;
  role: string;
  personality: string;
  voice_style: string;
  is_culprit: boolean;
  is_accomplice: boolean;
  secret_directive: string;
  apparent_motive: string;
  visual_description: string;
  scene_background: string;
}

export interface EvidenceChain {
  smoking_gun: {
    description: string;
    npc_source: string;
    trigger_scene: string;
    how_it_slips: string;
  };
  accomplice_proof: {
    description: string;
    npc_a: string;
    npc_b: string;
    shared_detail: string;
  }[];
  red_herrings: {
    description: string;
    misleads_toward: string;
    innocent_explanation: string;
  }[];
  timeline: {
    time: string;
    event: string;
    source: string;
    is_true: boolean;
    actual_truth?: string;
  }[];
  truth_summary: string;
}

export interface GeneratedScene {
  id: string;
  title: string;
  description: string;
  available_npcs: string[];
  background_npc: string;
  evidence_surfaced?: string[];
  transitions: {
    next?: string;
    submit?: string;
  };
  is_deduction?: boolean;
  is_ending?: boolean;
}

export interface ScoringRubric {
  rubric: {
    criteria: string;
    points: number;
    difficulty: "easy" | "medium" | "hard";
  }[];
  total_points: number;
  verdict_thresholds: {
    case_solved: number;
    partially_solved: number;
  };
}

// SSE Progress Events
export interface GenerationProgressEvent {
  type: "progress";
  step: string;
  status: "in_progress" | "done";
  message?: string;
  data?: Record<string, unknown>;
}

export interface GenerationReadyEvent {
  type: "ready";
  session_id: string;
}

export interface GenerationErrorEvent {
  type: "error";
  message: string;
}

export type GenerationEvent = GenerationProgressEvent | GenerationReadyEvent | GenerationErrorEvent;
