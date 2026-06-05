import type { DynamicState } from "./types";

const INITIAL_STATE: DynamicState = {
  outfit: { top: "white t-shirt", layer: null, bottom: "jeans" },
  location: "her apartment kitchen",
  mood: "relaxed",
  physical: {},
  relationship_to_user: "just met, polite curiosity",
};

let currentState: DynamicState = JSON.parse(JSON.stringify(INITIAL_STATE));

export function getState(): DynamicState {
  return JSON.parse(JSON.stringify(currentState));
}

export function resetState(): void {
  currentState = JSON.parse(JSON.stringify(INITIAL_STATE));
}

// Applies dot-notation state_changes with OVERWRITE semantics (not accumulating log)
export function applyStateChanges(changes: Record<string, unknown>): void {
  const state = currentState as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(changes)) {
    const parts = key.split(".");
    if (parts.length === 1) {
      state[key] = value;
    } else if (parts.length === 2) {
      const [parent, child] = parts;
      const parentObj = state[parent];
      if (parentObj && typeof parentObj === "object") {
        (parentObj as Record<string, unknown>)[child] = value;
      }
    }
  }
}

// WHITELIST: only these keys are valid in state_changes
const ALLOWED_KEYS = new Set([
  "outfit.top",
  "outfit.layer",
  "outfit.bottom",
  "location",
  "mood",
  "physical",
  "relationship_to_user",
  "notes",
]);

export function filterStateChanges(
  raw: Record<string, unknown>
): Record<string, unknown> {
  const filtered: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (ALLOWED_KEYS.has(key)) {
      filtered[key] = value;
    }
  }
  return filtered;
}
