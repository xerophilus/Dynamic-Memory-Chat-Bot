import type { ExtractionResult } from "./types";

export function parseExtraction(raw: string): ExtractionResult | null {
  // Strip markdown fences if present
  let text = raw.replace(/```[a-z]*\n?/gi, "").trim();
  // Extract first {...} block
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]);
    return {
      state_changes:
        typeof parsed.state_changes === "object" && parsed.state_changes !== null
          ? parsed.state_changes
          : {},
      new_episodic:
        typeof parsed.new_episodic === "string" ? parsed.new_episodic : null,
      no_change: parsed.no_change === true,
    };
  } catch {
    return null;
  }
}
