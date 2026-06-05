export interface Outfit {
  top: string | null;
  layer: string | null;
  bottom: string | null;
}

export interface DynamicState {
  outfit: Outfit;
  location: string;
  mood: string;
  physical: Record<string, string>;
  relationship_to_user: string;
  notes?: string;
}

export interface Episode {
  id: number;
  summary: string;
  embedding?: number[];
  ts: number;
}

export interface StaticCore {
  name: string;
  backstory: string;
  speech_style: string;
  base_traits: Record<string, number>;
}

export interface ExtractionResult {
  state_changes: Partial<Record<string, unknown>>;
  new_episodic: string | null;
  no_change: boolean;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}
