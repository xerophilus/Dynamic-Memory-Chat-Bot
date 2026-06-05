"use client";

import { useState, useRef, useEffect, useCallback } from "react";

interface Message {
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
}

interface Outfit {
  top: string | null;
  layer: string | null;
  bottom: string | null;
}

interface DynamicState {
  outfit: Outfit;
  location: string;
  mood: string;
  physical: Record<string, string>;
  relationship_to_user: string;
  notes?: string;
}

interface Episode {
  id: number;
  summary: string;
  ts: number;
}

interface StaticCore {
  name: string;
  backstory: string;
  speech_style: string;
  base_traits: Record<string, number>;
}

interface MemoryState {
  static: StaticCore;
  dynamic: DynamicState;
  episodic: Episode[];
}

interface TestTurnResult {
  turn: number;
  userMsg: string;
  assistantReply: string;
  extractionRaw: string;
  stateAfter: DynamicState;
}

interface TestResult {
  passed: boolean;
  finalState: DynamicState;
  episodes: Episode[];
  results: TestTurnResult[];
  evaluation: {
    turn6Reply: string;
    outfitInState: Outfit;
    passedOutfitTest: boolean;
    note: string;
  };
}

export default function MemoryTestPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [memoryState, setMemoryState] = useState<MemoryState | null>(null);
  const [lastExtractionRaw, setLastExtractionRaw] = useState<string>("");
  const [testRunning, setTestRunning] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [showTestResult, setShowTestResult] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch("/api/state");
      const data = await res.json();
      setMemoryState(data);
    } catch (e) {
      console.error("Failed to fetch state:", e);
    }
  }, []);

  useEffect(() => {
    fetchState();
  }, [fetchState]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || isStreaming) return;
    setInput("");
    setIsStreaming(true);

    setMessages((prev) => [
      ...prev,
      { role: "user", content: text },
      { role: "assistant", content: "", streaming: true },
    ]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });

      if (!res.body) throw new Error("No response body");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const payload = line.slice(6);
          if (payload === "[DONE]") break;

          try {
            const event = JSON.parse(payload);
            if (event.type === "text") {
              setMessages((prev) => {
                const copy = [...prev];
                const last = copy[copy.length - 1];
                if (last?.role === "assistant") {
                  copy[copy.length - 1] = {
                    ...last,
                    content: last.content + event.text,
                  };
                }
                return copy;
              });
            } else if (event.type === "extraction") {
              setLastExtractionRaw(event.raw ?? "");
              await fetchState();
            }
          } catch {
            // ignore parse errors on individual SSE events
          }
        }
      }
    } catch (e) {
      console.error("Stream error:", e);
    } finally {
      setMessages((prev) => {
        const copy = [...prev];
        const last = copy[copy.length - 1];
        if (last?.role === "assistant" && last.streaming) {
          copy[copy.length - 1] = { ...last, streaming: false };
        }
        return copy;
      });
      setIsStreaming(false);
      inputRef.current?.focus();
    }
  };

  const handleReset = async () => {
    await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reset: true }),
    });
    await fetch("/api/state/reset", { method: "POST" }).catch(() => {});
    setMessages([]);
    setLastExtractionRaw("");
    setTestResult(null);
    await fetchState();
  };

  const runAcceptanceTest = async () => {
    setTestRunning(true);
    setTestResult(null);
    setShowTestResult(true);
    try {
      const res = await fetch("/api/test", { method: "POST" });
      const data: TestResult = await res.json();
      setTestResult(data);
      await fetchState();
    } catch (e) {
      console.error("Test error:", e);
    } finally {
      setTestRunning(false);
    }
  };

  const traitBar = (value: number) => {
    const pct = Math.round(value * 100);
    return (
      <div className="flex items-center gap-2">
        <div className="flex-1 bg-gray-700 rounded-full h-1.5">
          <div
            className="bg-gray-400 h-1.5 rounded-full"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-xs text-gray-500 w-8 text-right">{pct}%</span>
      </div>
    );
  };

  return (
    <div className="flex h-screen overflow-hidden bg-gray-950">
      {/* Chat panel */}
      <div className="flex flex-col flex-1 min-w-0">
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
          <h1 className="text-lg font-semibold">Memory Engine — Chat with Mara</h1>
          <div className="flex gap-2">
            <button
              onClick={runAcceptanceTest}
              disabled={testRunning || isStreaming}
              className="px-3 py-1.5 text-xs bg-indigo-700 hover:bg-indigo-600 disabled:opacity-50 rounded transition-colors"
            >
              {testRunning ? "Running test..." : "Run Acceptance Test"}
            </button>
            <button
              onClick={handleReset}
              disabled={isStreaming}
              className="px-3 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 disabled:opacity-50 rounded transition-colors"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 && (
            <p className="text-gray-600 text-sm text-center mt-8">
              Start a conversation with Mara. Watch the state panels update on the right.
            </p>
          )}
          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-indigo-600 text-white rounded-br-sm"
                    : "bg-gray-800 text-gray-100 rounded-bl-sm"
                }`}
              >
                {msg.content || (msg.streaming ? <span className="animate-pulse">▋</span> : "")}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="border-t border-gray-800 p-4">
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              disabled={isStreaming}
              placeholder="Say something to Mara..."
              className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-sm placeholder-gray-500 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
            />
            <button
              onClick={sendMessage}
              disabled={isStreaming || !input.trim()}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg text-sm font-medium transition-colors"
            >
              Send
            </button>
          </div>
        </div>
      </div>

      {/* State inspector — right panel */}
      <div className="w-80 flex-shrink-0 border-l border-gray-800 overflow-y-auto">
        {/* Dynamic State — gold/amber */}
        <div className="border-b border-gray-800">
          <div className="px-3 py-2 bg-amber-950/40 border-b border-amber-900/30">
            <h2 className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
              Dynamic State
            </h2>
          </div>
          {memoryState ? (
            <div className="p-3 space-y-2 text-xs">
              <div>
                <span className="text-amber-600 font-medium">location:</span>{" "}
                <span className="text-amber-200">{memoryState.dynamic.location}</span>
              </div>
              <div>
                <span className="text-amber-600 font-medium">mood:</span>{" "}
                <span className="text-amber-200">{memoryState.dynamic.mood}</span>
              </div>
              <div>
                <span className="text-amber-600 font-medium">outfit:</span>
                <div className="ml-3 mt-0.5 space-y-0.5 text-amber-200">
                  <div>top: {memoryState.dynamic.outfit.top ?? "—"}</div>
                  <div>layer: {memoryState.dynamic.outfit.layer ?? "—"}</div>
                  <div>bottom: {memoryState.dynamic.outfit.bottom ?? "—"}</div>
                </div>
              </div>
              <div>
                <span className="text-amber-600 font-medium">relationship:</span>{" "}
                <span className="text-amber-200">{memoryState.dynamic.relationship_to_user}</span>
              </div>
              {Object.keys(memoryState.dynamic.physical).length > 0 && (
                <div>
                  <span className="text-amber-600 font-medium">physical:</span>
                  <pre className="text-amber-200 text-xs mt-0.5 whitespace-pre-wrap">
                    {JSON.stringify(memoryState.dynamic.physical, null, 2)}
                  </pre>
                </div>
              )}
              {memoryState.dynamic.notes && (
                <div>
                  <span className="text-amber-600 font-medium">notes:</span>{" "}
                  <span className="text-amber-200">{memoryState.dynamic.notes}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="p-3 text-xs text-gray-600">Loading...</div>
          )}
        </div>

        {/* Episodic Memory — green */}
        <div className="border-b border-gray-800">
          <div className="px-3 py-2 bg-green-950/40 border-b border-green-900/30">
            <h2 className="text-xs font-semibold text-green-400 uppercase tracking-wider">
              Episodic Memory ({memoryState?.episodic.length ?? 0})
            </h2>
          </div>
          <div className="p-3 space-y-2 text-xs">
            {memoryState?.episodic.length === 0 && (
              <p className="text-gray-600">No episodes yet.</p>
            )}
            {memoryState?.episodic.map((ep) => (
              <div key={ep.id} className="text-green-200 border-l-2 border-green-800 pl-2">
                <div className="text-green-600 text-xs mb-0.5">
                  #{ep.id} · {new Date(ep.ts).toLocaleTimeString()}
                </div>
                {ep.summary}
              </div>
            ))}
          </div>
        </div>

        {/* Last Extraction JSON — pink */}
        <div className="border-b border-gray-800">
          <div className="px-3 py-2 bg-pink-950/40 border-b border-pink-900/30">
            <h2 className="text-xs font-semibold text-pink-400 uppercase tracking-wider">
              Last Extraction
            </h2>
          </div>
          <div className="p-3">
            {lastExtractionRaw ? (
              <pre className="text-xs text-pink-200 whitespace-pre-wrap break-all">
                {lastExtractionRaw}
              </pre>
            ) : (
              <p className="text-xs text-gray-600">No extraction yet.</p>
            )}
          </div>
        </div>

        {/* Static Core — grey */}
        <div>
          <div className="px-3 py-2 bg-gray-800/60 border-b border-gray-700">
            <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
              Static Core
            </h2>
          </div>
          {memoryState && (
            <div className="p-3 space-y-2 text-xs text-gray-400">
              <div>
                <span className="text-gray-500 font-medium">name:</span>{" "}
                {memoryState.static.name}
              </div>
              <div>
                <span className="text-gray-500 font-medium">backstory:</span>{" "}
                {memoryState.static.backstory}
              </div>
              <div>
                <span className="text-gray-500 font-medium">speech:</span>{" "}
                {memoryState.static.speech_style}
              </div>
              <div>
                <span className="text-gray-500 font-medium">traits:</span>
                <div className="mt-1 space-y-1">
                  {Object.entries(memoryState.static.base_traits).map(([trait, val]) => (
                    <div key={trait}>
                      <div className="flex justify-between mb-0.5">
                        <span>{trait}</span>
                      </div>
                      {traitBar(val)}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Acceptance test result modal */}
      {showTestResult && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-gray-800 sticky top-0 bg-gray-900">
              <h2 className="font-semibold">Acceptance Test Results</h2>
              <button
                onClick={() => setShowTestResult(false)}
                className="text-gray-500 hover:text-gray-300"
              >
                ✕
              </button>
            </div>
            <div className="p-4 space-y-4">
              {testRunning && (
                <div className="text-center text-gray-400 py-8">
                  <div className="animate-pulse text-2xl mb-2">⏳</div>
                  Running 6-turn test... (this makes real API calls)
                </div>
              )}
              {testResult && (
                <>
                  <div
                    className={`px-4 py-3 rounded-lg text-sm font-medium ${
                      testResult.passed
                        ? "bg-green-900/40 border border-green-700 text-green-300"
                        : "bg-red-900/40 border border-red-700 text-red-300"
                    }`}
                  >
                    {testResult.passed ? "PASSED" : "FAILED"} —{" "}
                    {testResult.evaluation.note}
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-amber-400 uppercase mb-2">
                      Final Outfit in State
                    </h3>
                    <pre className="text-xs text-amber-200 bg-gray-800 p-3 rounded">
                      {JSON.stringify(testResult.evaluation.outfitInState, null, 2)}
                    </pre>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-indigo-400 uppercase mb-2">
                      Turn 6 Reply
                    </h3>
                    <div className="text-sm text-gray-200 bg-gray-800 p-3 rounded">
                      {testResult.evaluation.turn6Reply}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-green-400 uppercase mb-2">
                      Episodes Created
                    </h3>
                    {testResult.episodes.length === 0 ? (
                      <p className="text-xs text-gray-600">None</p>
                    ) : (
                      <div className="space-y-1">
                        {testResult.episodes.map((ep) => (
                          <div
                            key={ep.id}
                            className="text-xs text-green-200 border-l-2 border-green-800 pl-2"
                          >
                            #{ep.id}: {ep.summary}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-gray-400 uppercase mb-2">
                      Turn-by-Turn
                    </h3>
                    <div className="space-y-3">
                      {testResult.results.map((r) => (
                        <div key={r.turn} className="bg-gray-800 rounded p-3 text-xs">
                          <div className="text-gray-500 mb-1">Turn {r.turn}</div>
                          <div className="text-blue-300 mb-1">
                            User: {r.userMsg}
                          </div>
                          <div className="text-gray-200 mb-1">
                            Mara: {r.assistantReply}
                          </div>
                          <details>
                            <summary className="text-pink-400 cursor-pointer">
                              Extraction
                            </summary>
                            <pre className="text-pink-200 mt-1 whitespace-pre-wrap break-all">
                              {r.extractionRaw}
                            </pre>
                          </details>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
