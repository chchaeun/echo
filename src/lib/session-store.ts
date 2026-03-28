import { GameSession } from "./types";

const MAX_SESSIONS = 50;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

// In-memory session store — survives Turbopack hot reloads via globalThis
const globalForSessions = globalThis as typeof globalThis & {
  __echoSessions?: Map<string, GameSession>;
};
if (!globalForSessions.__echoSessions) {
  globalForSessions.__echoSessions = new Map();
}
const sessions = globalForSessions.__echoSessions;

function evictExpired(): void {
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (session.createdAt && now - session.createdAt > SESSION_TTL_MS) {
      sessions.delete(id);
    }
  }
}

function evictOldestIfNeeded(): void {
  evictExpired();
  if (sessions.size >= MAX_SESSIONS) {
    // Evict oldest session
    let oldestId: string | null = null;
    let oldestTime = Infinity;
    for (const [id, session] of sessions) {
      const t = session.createdAt || 0;
      if (t < oldestTime) {
        oldestTime = t;
        oldestId = id;
      }
    }
    if (oldestId) sessions.delete(oldestId);
  }
}

export function createSession(sessionId: string): GameSession {
  evictOldestIfNeeded();
  const session: GameSession = {
    sessionId,
    currentScene: "scene-1",
    turnCount: 0,
    conversationHistory: [],
    sharedMemories: [],
    endingPath: null,
    createdAt: Date.now(),
  };
  sessions.set(sessionId, session);
  return session;
}

export function getSession(sessionId: string): GameSession | undefined {
  evictExpired();
  const session = sessions.get(sessionId);
  if (session && session.createdAt && Date.now() - session.createdAt > SESSION_TTL_MS) {
    sessions.delete(sessionId);
    return undefined;
  }
  return session;
}

export function updateSession(session: GameSession): void {
  sessions.set(session.sessionId, session);
}

export function deleteSession(sessionId: string): void {
  sessions.delete(sessionId);
}

export function resetSession(sessionId: string): GameSession | undefined {
  const session = sessions.get(sessionId);
  if (!session) return undefined;

  // Reset gameplay state but preserve generated content
  session.currentScene = session.generatedScenes?.[0]?.id || "scene-1";
  session.turnCount = 0;
  session.conversationHistory = [];
  session.sharedMemories = [];
  session.endingPath = null;

  sessions.set(sessionId, session);
  return session;
}
