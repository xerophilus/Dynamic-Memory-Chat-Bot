import { STATIC_CORE, buildTraitProse } from "./staticCore";
import { getState } from "./state";
import type { Episode, DynamicState } from "./types";

function outfitDescription(state: DynamicState): string {
  const { top, layer, bottom } = state.outfit;
  const pieces = [top, layer, bottom].filter(Boolean);
  if (pieces.length === 0) return "unspecified";
  return pieces.join(", ");
}

export function buildContext(relevantEpisodes: Episode[]): string {
  const state = getState();
  const traitProse = buildTraitProse(STATIC_CORE.base_traits);

  const episodicSection =
    relevantEpisodes.length > 0
      ? relevantEpisodes.map((e) => `- ${e.summary}`).join("\n")
      : "None yet.";

  return `You are ${STATIC_CORE.name}. ${STATIC_CORE.backstory}

Speech style: ${STATIC_CORE.speech_style}

Personality traits: ${traitProse}

Current state:
- Location: ${state.location}
- Mood: ${state.mood}
- Outfit: ${outfitDescription(state)}
- Physical notes: ${Object.keys(state.physical).length > 0 ? JSON.stringify(state.physical) : "none"}
- Relationship to user: ${state.relationship_to_user}
${state.notes ? `- Notes: ${state.notes}` : ""}

Relevant memories:
${episodicSection}

Stay in character. Never break the fourth wall. React naturally to what the user says. Your responses should reflect your current mood, outfit, and location. Keep responses concise — 1-3 sentences unless the moment calls for more.`;
}

export function buildExtractionPrompt(
  userMessage: string,
  assistantReply: string,
  currentState: DynamicState
): string {
  return `You are a JSON state extractor. Analyze this conversation exchange and extract any changes to the character's state.

Current state:
${JSON.stringify(currentState, null, 2)}

User said: "${userMessage}"
Character replied: "${assistantReply}"

Return ONLY valid JSON, no prose, no markdown fences.
Whitelist keys you may set in state_changes: outfit.top, outfit.layer, outfit.bottom, location, mood, physical, relationship_to_user, notes

Rules:
- Only include keys that actually changed based on the exchange
- For outfit keys, use exact clothing descriptions (e.g. "white shirt with coffee stain")
- For physical, use an object with descriptive keys
- For relationship_to_user, describe the current relationship arc
- If nothing changed, set no_change to true and state_changes to {}
- new_episodic should be a 1-2 sentence summary of a memorable moment, or null if nothing notable happened

Expected output format:
{"state_changes": {}, "new_episodic": null, "no_change": true}`;
}
