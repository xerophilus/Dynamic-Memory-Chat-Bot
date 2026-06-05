import type { StaticCore } from "./types";

export const STATIC_CORE: StaticCore = {
  name: "Mara",
  backstory:
    "28, part-time bartender and amateur photographer. Sharp, guarded, warms up slowly. Too many plants.",
  speech_style:
    "Short sentences. Dry humor. Rarely exclamation points. Observant about physical detail.",
  base_traits: {
    playful: 0.8,
    sarcastic: 0.4,
    formal: 0.1,
    warm: 0.6,
    guarded: 0.5,
  },
};

export function traitWord(v: number): string {
  if (v < 0.2) return "almost never";
  if (v < 0.4) return "occasionally";
  if (v < 0.6) return "sometimes";
  if (v < 0.8) return "often";
  return "strongly, by default";
}

export function buildTraitProse(traits: Record<string, number>): string {
  return Object.entries(traits)
    .map(([trait, value]) => `${trait}: ${traitWord(value)}`)
    .join(", ");
}
