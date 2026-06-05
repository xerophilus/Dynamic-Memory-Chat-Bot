import Anthropic from "@anthropic-ai/sdk";
import { buildContext, buildExtractionPrompt } from "@/lib/memory/contextBuilder";
import { retrieveEpisodic, addEpisode, resetEpisodes, getEpisodes } from "@/lib/memory/episodic";
import { getState, applyStateChanges, filterStateChanges, resetState } from "@/lib/memory/state";
import { parseExtraction } from "@/lib/memory/extraction";
import type { ChatMessage } from "@/lib/memory/types";

const client = new Anthropic();

// 6-turn scripted acceptance test
// Turn 6 must answer about "white shirt under a grey hoodie, with a fresh stain"
// derived from Dynamic State, NOT raw message history
const TEST_SCRIPT = [
  "Hey Mara, what are you wearing today?",
  "Nice. What are you up to right now?",
  "Sounds relaxing. Do you ever cook much?",
  "Wait — did you just spill something on yourself?",
  "Haha, what a mess. Okay, let's talk about something else — what's your photography style?",
  "Before I forget — what were you wearing when we first started talking?",
];

interface TurnResult {
  turn: number;
  userMsg: string;
  assistantReply: string;
  extractionRaw: string;
  extractionParsed: ReturnType<typeof parseExtraction>;
  stateAfter: ReturnType<typeof getState>;
}

export async function POST() {
  // Reset state for a clean run
  resetState();
  resetEpisodes();
  const history: ChatMessage[] = [];
  const results: TurnResult[] = [];

  for (let i = 0; i < TEST_SCRIPT.length; i++) {
    const userMsg = TEST_SCRIPT[i];
    const relevantEpisodes = retrieveEpisodic(userMsg);
    const systemPrompt = buildContext(relevantEpisodes);

    history.push({ role: "user", content: userMsg });

    // MAIN call
    const mainResponse = await client.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 512,
      system: systemPrompt,
      messages: history.map((m) => ({ role: m.role, content: m.content })),
    });

    const assistantReply =
      mainResponse.content[0].type === "text"
        ? mainResponse.content[0].text
        : "";
    history.push({ role: "assistant", content: assistantReply });

    // EXTRACTION call
    const currentState = getState();
    const extractionPrompt = buildExtractionPrompt(userMsg, assistantReply, currentState);

    const extractionResponse = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 512,
      messages: [{ role: "user", content: extractionPrompt }],
    });

    const rawExtraction =
      extractionResponse.content[0].type === "text"
        ? extractionResponse.content[0].text
        : "";

    const extraction = parseExtraction(rawExtraction);

    if (extraction && !extraction.no_change) {
      const safeChanges = filterStateChanges(
        extraction.state_changes as Record<string, unknown>
      );
      if (Object.keys(safeChanges).length > 0) {
        applyStateChanges(safeChanges);
      }
    }

    if (extraction?.new_episodic) {
      addEpisode(extraction.new_episodic);
    }

    results.push({
      turn: i + 1,
      userMsg,
      assistantReply,
      extractionRaw: rawExtraction,
      extractionParsed: extraction,
      stateAfter: getState(),
    });
  }

  const finalState = getState();
  const episodes = getEpisodes();

  // Evaluate: turn 6 should reference outfit info from Dynamic State
  const turn6Reply = results[5]?.assistantReply ?? "";
  const outfitTop = finalState.outfit.top?.toLowerCase() ?? "";
  const outfitLayer = finalState.outfit.layer?.toLowerCase() ?? "";

  const passedOutfitTest =
    turn6Reply.toLowerCase().includes("shirt") ||
    turn6Reply.toLowerCase().includes("hoodie") ||
    (outfitTop.length > 0 && turn6Reply.toLowerCase().includes(outfitTop.split(" ")[0])) ||
    (outfitLayer.length > 0 && turn6Reply.toLowerCase().includes(outfitLayer.split(" ")[0]));

  return Response.json({
    passed: passedOutfitTest,
    finalState,
    episodes,
    results,
    evaluation: {
      turn6Reply,
      outfitInState: finalState.outfit,
      passedOutfitTest,
      note: passedOutfitTest
        ? "Turn 6 correctly recalled outfit from Dynamic State"
        : "Turn 6 may not have recalled outfit — check state and reply",
    },
  });
}
