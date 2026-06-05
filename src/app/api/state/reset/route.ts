import { resetState } from "@/lib/memory/state";
import { resetEpisodes } from "@/lib/memory/episodic";

export async function POST() {
  resetState();
  resetEpisodes();
  return Response.json({ ok: true });
}
