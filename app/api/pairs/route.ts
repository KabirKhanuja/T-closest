import { BadRequest, findClosestPairs } from "@/lib/server/library";
import { readJson, respond } from "@/lib/server/respond";
import type { PairsRequest } from "@/lib/types";

// POST /api/pairs  { features, t, indianOnly, compare }
export async function POST(request: Request) {
  let body: PairsRequest;
  try {
    body = await readJson<PairsRequest>(request);
  } catch (err) {
    return respond(() => { throw err; });
  }
  return respond(() => {
    if (!body || typeof body !== "object") throw new BadRequest("The request body must be a JSON object.");
    return findClosestPairs(body);
  });
}
