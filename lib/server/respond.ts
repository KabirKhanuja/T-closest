import { BadRequest } from "./library";

/** Run a handler and turn its result (or its error) into a JSON response. */
export function respond<T>(work: () => T): Response {
  try {
    return Response.json(work());
  } catch (err) {
    if (err instanceof BadRequest) {
      return Response.json({ error: err.message }, { status: 400 });
    }
    console.error(err);
    return Response.json({ error: "Something went wrong on the server." }, { status: 500 });
  }
}

/** Parse a JSON request body. A missing or broken body becomes a 400. */
export async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new BadRequest("The request body must be JSON.");
  }
}
