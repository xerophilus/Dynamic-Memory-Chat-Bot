import { getState } from "@/lib/memory/state";
import { getEpisodes } from "@/lib/memory/episodic";
import { STATIC_CORE } from "@/lib/memory/staticCore";

export async function GET() {
  return Response.json({
    static: STATIC_CORE,
    dynamic: getState(),
    episodic: getEpisodes(),
  });
}
