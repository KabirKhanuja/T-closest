import { getMeta } from "@/lib/server/library";
import { respond } from "@/lib/server/respond";

export async function GET(request: Request) {
  void request.url; // library is read at request time, not at build time
  return respond(() => getMeta());
}
