import { MemoryEntry, GameSession } from "./types";

export function addMemory(
  session: GameSession,
  sourceNpc: string,
  content: string,
  tags: string[] = []
): MemoryEntry {
  const entry: MemoryEntry = {
    sourceNpc,
    content,
    turnNumber: session.turnCount,
    timestamp: new Date().toISOString(),
    tags,
  };
  session.sharedMemories.push(entry);
  return entry;
}

export function getMemories(session: GameSession): MemoryEntry[] {
  return session.sharedMemories;
}

export function getMemoriesForNPC(
  session: GameSession,
  _npcId: string
): MemoryEntry[] {
  // All NPCs can read all shared memories (cross-NPC knowledge transfer)
  return session.sharedMemories;
}

export function getRecentMemories(
  session: GameSession,
  limit: number = 10
): MemoryEntry[] {
  return session.sharedMemories.slice(-limit);
}

export function formatMemoriesForPrompt(memories: MemoryEntry[]): string {
  if (memories.length === 0) return "No shared memories yet.";
  return memories
    .map(
      (m) =>
        `[Turn ${m.turnNumber}, ${m.sourceNpc}]: ${m.content}`
    )
    .join("\n");
}
