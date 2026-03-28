// NPC instance
export interface NPC {
  id: string;
  name: string;
  role: string;
  personality: string;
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
  ending?: string;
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
}
