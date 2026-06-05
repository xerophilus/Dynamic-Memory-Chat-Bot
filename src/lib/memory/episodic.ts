import type { Episode } from "./types";

let episodes: Episode[] = [];
let nextId = 1;

export function addEpisode(summary: string): Episode {
  const episode: Episode = {
    id: nextId++,
    summary,
    ts: Date.now(),
  };
  episodes.push(episode);
  return episode;
}

export function getEpisodes(): Episode[] {
  return [...episodes];
}

export function resetEpisodes(): void {
  episodes = [];
  nextId = 1;
}

// Naive keyword retrieval for v1 — returns top-N by keyword overlap
export function retrieveEpisodic(query: string, topN = 3): Episode[] {
  if (episodes.length === 0) return [];

  const queryWords = new Set(
    query
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3)
  );

  if (queryWords.size === 0) {
    // Return most recent N
    return episodes.slice(-topN);
  }

  const scored = episodes.map((ep) => {
    const epWords = ep.summary.toLowerCase().split(/\s+/);
    const overlap = epWords.filter((w) => queryWords.has(w)).length;
    return { ep, score: overlap };
  });

  scored.sort((a, b) => b.score - a.score || b.ep.ts - a.ep.ts);
  return scored.slice(0, topN).map((s) => s.ep);
}
