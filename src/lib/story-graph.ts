import { Scene } from "./types";

export const SCENES: Record<string, Scene> = {
  "scene-1": {
    id: "scene-1",
    title: "Awakening",
    description:
      "Player (Security Officer) wakes to emergency alarm. ARIA briefs: crew member found unconscious with an abdominal wound. The victim was found face-down in Sector 4.",
    availableNpcs: ["aria"],
    transitions: { next: "scene-2" },
  },
  "scene-2": {
    id: "scene-2",
    title: "The Witness",
    description:
      "Interview Jake in crew quarters. He claims to have heard strange noises. KEY SLIP: describes wound on abdomen even though victim was face-down (wound hidden). Also mentions 'surgical instrument' — unusual for maintenance crew.",
    availableNpcs: ["jake", "aria"],
    transitions: { next: "scene-3" },
  },
  "scene-3": {
    id: "scene-3",
    title: "The Expert",
    description:
      "Consult Dr. Yuna in medical bay. She reviews medical records. MEMORY PROOF: If player mentions injury detail from Scene 2, Yuna reacts with subtle tells. Her medical report was timestamped at 0245, 5 minutes BEFORE the emergency call at 0250.",
    availableNpcs: ["yuna", "aria"],
    transitions: { next: "scene-4" },
  },
  "scene-4": {
    id: "scene-4",
    title: "The Deduction",
    description:
      "ARIA summarizes all collected evidence and anomalies. Player is presented with a free-text input field to write their deduction: Who is responsible, and why?",
    availableNpcs: ["aria"],
    isDeduction: true,
    transitions: { submit: "scene-5" },
  },
  "scene-5": {
    id: "scene-5",
    title: "Investigation Report",
    description:
      "AI evaluates the player's deduction using Structured Outputs. Scores based on: correct culprit identification, evidence cited, accomplice relationship detected, reasoning quality. Shows detailed report with evidence checklist, score, verdict, and truth reveal.",
    availableNpcs: ["aria"],
    transitions: {},
    ending: "scored",
  },
};

export const INITIAL_SCENE = "scene-1";

export const SCENE_BACKGROUNDS: Record<string, string> = {
  "scene-1": "/assets/backgrounds/bridge.png",
  "scene-2": "/assets/backgrounds/corridor.png",
  "scene-3": "/assets/backgrounds/medbay.png",
  "scene-4": "/assets/backgrounds/bridge.png",
  "scene-5": "/assets/backgrounds/bridge.png",
};

export const SCENE_PRIMARY_NPC: Record<string, string> = {
  "scene-1": "aria",
  "scene-2": "jake",
  "scene-3": "yuna",
  "scene-4": "aria",
  "scene-5": "aria",
};
