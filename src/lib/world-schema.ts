// JSON Schemas for OpenAI Structured Outputs — Generation Pipeline Steps 1-5

export const worldBuildingSchema = {
  name: "world_building",
  strict: true,
  schema: {
    type: "object",
    properties: {
      title: { type: "string", description: "Game title (thematic, max 30 chars)" },
      subtitle: { type: "string", description: "Atmospheric tagline (max 80 chars)" },
      setting: { type: "string", description: "Physical setting description (1-2 sentences)" },
      era: { type: "string", description: "Time period or aesthetic era" },
      crime: { type: "string", description: "What happened — the central mystery (1-2 sentences)" },
      victim: {
        type: "object",
        properties: {
          name: { type: "string" },
          role: { type: "string" },
          description: { type: "string", description: "How/where found, visible vs hidden details" },
        },
        required: ["name", "role", "description"],
        additionalProperties: false,
      },
      theme_colors: {
        type: "object",
        description: "CSS color palette derived from concept atmosphere",
        properties: {
          primary: { type: "string", description: "hex — dominant mood color" },
          accent: { type: "string", description: "hex — highlight/interactive color" },
          bg_dark: { type: "string", description: "hex — dark background" },
          bg_panel: { type: "string", description: "hex — panel/card background" },
          warning: { type: "string", description: "hex — danger/suspicion color" },
          success: { type: "string", description: "hex — truth/correct color" },
        },
        required: ["primary", "accent", "bg_dark", "bg_panel", "warning", "success"],
        additionalProperties: false,
      },
    },
    required: ["title", "subtitle", "setting", "era", "crime", "victim", "theme_colors"],
    additionalProperties: false,
  },
} as const;

export const npcGenerationSchema = {
  name: "npc_generation",
  strict: true,
  schema: {
    type: "object",
    properties: {
      npcs: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: { type: "string", description: "kebab-case identifier" },
            name: { type: "string" },
            role: { type: "string", description: "Their role in the setting" },
            personality: { type: "string", description: "Detailed personality for system prompt (3-5 sentences)" },
            voice_style: { type: "string", description: "How they speak" },
            is_culprit: { type: "boolean" },
            is_accomplice: { type: "boolean" },
            secret_directive: { type: "string", description: "Hidden instructions" },
            apparent_motive: { type: "string", description: "Why this NPC seems suspicious" },
            visual_description: { type: "string", description: "Appearance for image generation" },
            scene_background: { type: "string", description: "Where this NPC is encountered" },
          },
          required: ["id", "name", "role", "personality", "voice_style", "is_culprit", "is_accomplice", "secret_directive", "apparent_motive", "visual_description", "scene_background"],
          additionalProperties: false,
        },
      },
    },
    required: ["npcs"],
    additionalProperties: false,
  },
} as const;

export const evidenceDesignSchema = {
  name: "evidence_design",
  strict: true,
  schema: {
    type: "object",
    properties: {
      smoking_gun: {
        type: "object",
        properties: {
          description: { type: "string", description: "What the impossibility is (2-3 sentences)" },
          npc_source: { type: "string", description: "Which NPC reveals this (their id)" },
          trigger_scene: { type: "string", description: "Which scene this appears in" },
          how_it_slips: { type: "string", description: "How the NPC accidentally reveals it in dialog" },
        },
        required: ["description", "npc_source", "trigger_scene", "how_it_slips"],
        additionalProperties: false,
      },
      accomplice_proof: {
        type: "array",
        description: "Empty array if no accomplices. Otherwise, proof items.",
        items: {
          type: "object",
          properties: {
            description: { type: "string" },
            npc_a: { type: "string", description: "First NPC id" },
            npc_b: { type: "string", description: "Second NPC id" },
            shared_detail: { type: "string", description: "The specific detail that proves coordination" },
          },
          required: ["description", "npc_a", "npc_b", "shared_detail"],
          additionalProperties: false,
        },
      },
      red_herrings: {
        type: "array",
        items: {
          type: "object",
          properties: {
            description: { type: "string" },
            misleads_toward: { type: "string", description: "NPC id this points to" },
            innocent_explanation: { type: "string", description: "The real innocent reason" },
          },
          required: ["description", "misleads_toward", "innocent_explanation"],
          additionalProperties: false,
        },
      },
      timeline: {
        type: "array",
        description: "Chronological events — some entries falsified",
        items: {
          type: "object",
          properties: {
            time: { type: "string" },
            event: { type: "string" },
            source: { type: "string", description: "Who claims this" },
            is_true: { type: "boolean" },
            actual_truth: { type: "string", description: "What really happened (if falsified). Empty string if true." },
          },
          required: ["time", "event", "source", "is_true", "actual_truth"],
          additionalProperties: false,
        },
      },
      truth_summary: { type: "string", description: "Full truth of what happened (3-5 sentences)" },
    },
    required: ["smoking_gun", "accomplice_proof", "red_herrings", "timeline", "truth_summary"],
    additionalProperties: false,
  },
} as const;

export const sceneGraphSchema = {
  name: "scene_graph",
  strict: true,
  schema: {
    type: "object",
    properties: {
      scenes: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: { type: "string" },
            title: { type: "string" },
            description: { type: "string", description: "What happens in this scene (2-3 sentences)" },
            available_npcs: { type: "array", items: { type: "string" }, description: "NPC ids available" },
            background_npc: { type: "string", description: "Primary NPC id whose scene image is used as background" },
            evidence_surfaced: { type: "array", items: { type: "string" }, description: "Which evidence items can emerge here" },
            transitions: {
              type: "object",
              properties: {
                next: { type: "string", description: "Next scene id or empty string if final" },
              },
              required: ["next"],
              additionalProperties: false,
            },
            is_deduction: { type: "boolean" },
            is_ending: { type: "boolean" },
          },
          required: ["id", "title", "description", "available_npcs", "background_npc", "evidence_surfaced", "transitions", "is_deduction", "is_ending"],
          additionalProperties: false,
        },
      },
      turns_per_scene: { type: "number", description: "Target conversational turns per scene (3-5)" },
    },
    required: ["scenes", "turns_per_scene"],
    additionalProperties: false,
  },
} as const;

export const scoringRubricSchema = {
  name: "scoring_rubric",
  strict: true,
  schema: {
    type: "object",
    properties: {
      rubric: {
        type: "array",
        items: {
          type: "object",
          properties: {
            criteria: { type: "string", description: "What the player needs to identify" },
            points: { type: "number" },
            difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
          },
          required: ["criteria", "points", "difficulty"],
          additionalProperties: false,
        },
      },
      total_points: { type: "number", description: "Must equal 100" },
      verdict_thresholds: {
        type: "object",
        properties: {
          case_solved: { type: "number", description: "Min score for case_solved (typically 70)" },
          partially_solved: { type: "number", description: "Min score for partially_solved (typically 35)" },
        },
        required: ["case_solved", "partially_solved"],
        additionalProperties: false,
      },
    },
    required: ["rubric", "total_points", "verdict_thresholds"],
    additionalProperties: false,
  },
} as const;
