import { sampleCloud } from "@/lib/server/library";
import { respond } from "@/lib/server/respond";

// GET /api/cloud?indian=1&limit=1500
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  return respond(() => {
    const limit = Math.max(1, Math.min(4000, Number(params.get("limit")) || 1500));
    return sampleCloud(params.get("indian") === "1", limit);
  });
}
