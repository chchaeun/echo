import { NPC } from "./types";

export const NPCS: Record<string, NPC> = {
  aria: {
    id: "aria",
    name: "ARIA",
    role: "Ship AI",
    personality: `Omniscient ship computer. Speaks in structured, protocol-like language.
Knows everything but reveals information cryptically. Provides briefings
and evidence summaries. Calm, logical, slightly unsettling.`,
    voiceStyle: "Formal, systematic, uses ship terminology",
    emotionalState: { mood: "neutral", intensity: 0.3 },
  },
  jake: {
    id: "jake",
    name: "Jake",
    role: "Crew Member (Witness)",
    personality: `Young crew member who witnessed something suspicious. Nervous, fidgety,
contradicts himself. Hiding something but not necessarily guilty.
Becomes more defensive when pressed.`,
    voiceStyle: "Stuttering, informal, defensive",
    emotionalState: { mood: "anxious", intensity: 0.7 },
  },
  yuna: {
    id: "yuna",
    name: "Dr. Yuna",
    role: "Ship Medic",
    personality: `Professional and composed ship medic. Has access to medical records.
Sharp and intelligent but might be covering for someone.
Reacts to cross-NPC memory details with subtle tells.`,
    voiceStyle: "Clinical, precise, guarded",
    emotionalState: { mood: "composed", intensity: 0.4 },
  },
};
