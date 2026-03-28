import { Scene } from "./types";

export const SCENES: Record<string, Scene> = {
  "scene-1": {
    id: "scene-1",
    title: "Awakening",
    description:
      "Player (Security Officer) wakes to emergency alarm. ARIA briefs: crew member found unconscious.",
    availableNpcs: ["aria"],
    transitions: { next: "scene-2" },
  },
  "scene-2": {
    id: "scene-2",
    title: "The Witness",
    description:
      "Interview Jake in crew quarters. He claims to have heard strange noises. Key detail: mentions specific injury/wound details.",
    availableNpcs: ["jake", "aria"],
    transitions: { next: "scene-3" },
  },
  "scene-3": {
    id: "scene-3",
    title: "The Expert",
    description:
      "Consult Dr. Yuna in medical bay. She reviews medical records. MEMORY PROOF: Yuna reacts to injury detail from Scene 2.",
    availableNpcs: ["yuna", "aria"],
    transitions: { next: "scene-4" },
  },
  "scene-4": {
    id: "scene-4",
    title: "The Choice",
    description:
      "ARIA summarizes evidence. Player must choose: Accuse Jake or Accuse Dr. Yuna.",
    availableNpcs: ["aria"],
    isBranching: true,
    transitions: {
      accuse_jake: "scene-5a",
      accuse_yuna: "scene-5b",
    },
  },
  "scene-5a": {
    id: "scene-5a",
    title: "Truth Revealed",
    description: "Correct accusation. The real culprit is exposed. Mystery solved.",
    availableNpcs: ["aria"],
    transitions: {},
    ending: "truth",
  },
  "scene-5b": {
    id: "scene-5b",
    title: "Wrong Call",
    description:
      "Wrong accusation. Dramatic reveal of the actual truth. Player learns they were misled.",
    availableNpcs: ["aria"],
    transitions: {},
    ending: "wrong_accusation",
  },
};

export const INITIAL_SCENE = "scene-1";
export const BRANCHING_SCENE = "scene-4";
