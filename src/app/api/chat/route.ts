import Anthropic from "@anthropic-ai/sdk";
import { NextRequest } from "next/server";
import { buildContext, buildExtractionPrompt } from "@/lib/memory/contextBuilder";
import { retrieveEpisodic, addEpisode } from "@/lib/memory/episodic";
import { getState, applyStateChanges, filterStateChanges } from "@/lib/memory/state";
import { parseExtraction } from "@/lib/memory/extraction";
import type { ChatMessage } from "@/lib/memory/types";

const client = new Anthropic();

// In-memory conversation history (module-level, shared across requests in dev)
let conversationHistory: ChatMessage[] = [];

export function resetConversation(): void {
  conversationHistory = [];
}

export async function POST(req: NextRequest) {
  const { message, reset } = await req.json();

  if (reset) {
    conversationHistory = [];
    return Response.json({ ok: true });
  }

  if (!message || typeof message !== "string") {
    return Response.json({ error: "message required" }, { status: 400 });
  }

  // Retrieve relevant episodic memories
  const relevantEpisodes = retrieveEpisodic(message);

  // Build system prompt from all memory layers
  const systemPrompt = buildContext(relevantEpisodes);

  // Add user message to history
  conversationHistory.push({ role: "user", content: message });

  // Stream MAIN call — character reply
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let assistantReply = "";

      try {
        const mainStream = client.messages.stream({
          model: "claude-opus-4-8",
          max_tokens: 1024,
          system: systemPrompt,
          messages: conversationHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        });

        for await (const event of mainStream) {
          if (
            event.type === "content_block_delta" &&
            event.delta.type === "text_delta"
          ) {
            assistantReply += event.delta.text;
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: "text", text: event.delta.text })}\n\n`
              )
            );
          }
        }

        // Add assistant reply to history
        conversationHistory.push({ role: "assistant", content: assistantReply });

        // EXTRACTION call — JSON state update (runs after reply is done)
        const currentState = getState();
        const extractionPrompt = buildExtractionPrompt(
          message,
          assistantReply,
          currentState
        );

        try {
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

          // Send extraction result so UI can update inspector
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: "extraction",
                raw: rawExtraction,
                parsed: extraction,
              })}\n\n`
            )
          );
        } catch (extractErr) {
          console.error("Extraction error:", extractErr);
        }

        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      } catch (err) {
        console.error("Chat error:", err);
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "error", error: String(err) })}\n\n`
          )
        );
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
