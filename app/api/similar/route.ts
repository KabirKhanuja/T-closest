import { BadRequest, findSimilar } from "@/lib/server/library";
import { readJson, respond } from "@/lib/server/respond";
import type { SimilarRequest } from "@/lib/types";

// POST /api/similar  { songIndex | vector, features, t, indianOnly }
export async function POST(request: Request) {
  let body: SimilarRequest;
  try {
    body = await readJson<SimilarRequest>(request);
  } catch (err) {
    return respond(() => { throw err; });
  }
  return respond(() => {
    if (!body || typeof body !== "object") throw new BadRequest("The request body must be a JSON object.");
    return findSimilar(body);
  });
}
