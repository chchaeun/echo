import { GameSession } from "./types";

// In-memory session store (no Supabase needed for hackathon demo)
const sessions = new Map<string, GameSession>();

export function createSession(sessionId: string): GameSession {
  const session: GameSession = {
    sessionId,
    currentScene: "scene-1",
    turnCount: 0,
    conversationHistory: [],
    sharedMemories: [],
    endingPath: null,
  };
  sessions.set(sessionId, session);
  return session;
}

export function getSession(sessionId: string): GameSession | undefined {
  return sessions.get(sessionId);
}

export function updateSession(session: GameSession): void {
  sessions.set(session.sessionId, session);
}

export function deleteSession(sessionId: string): void {
  sessions.delete(sessionId);
}
