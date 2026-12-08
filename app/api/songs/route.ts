import { searchSongs } from "@/lib/server/library";
import { respond } from "@/lib/server/respond";
import type { SongSearchResponse } from "@/lib/types";

// GET /api/songs?q=kesariya&indian=1&limit=8
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  return respond<SongSearchResponse>(() => {
    const limit = Math.max(1, Math.min(25, Number(params.get("limit")) || 8));
    const query = (params.get("q") ?? "").slice(0, 100);
    return { songs: searchSongs(query, params.get("indian") === "1", limit) };
  });
}
