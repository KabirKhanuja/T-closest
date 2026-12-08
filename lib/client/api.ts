/**
 * Typed helpers for calling the API routes from client components.
 * Every helper throws an Error with a readable message when the call fails.
 */
import type {
  ApiError,
  CloudResponse,
  MetaResponse,
  PairsRequest,
  PairsResponse,
  SimilarRequest,
  SimilarResponse,
  Song,
  SongSearchResponse,
} from "../types";

async function parse<T>(res: Response): Promise<T> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // fall through to the generic message
  }
  if (!res.ok) {
    const message = (body as ApiError | null)?.error ?? `Request failed (${res.status}).`;
    throw new Error(message);
  }
  return body as T;
}

function post<T>(url: string, payload: unknown, signal?: AbortSignal): Promise<T> {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  }).then((res) => parse<T>(res));
}

export function fetchMeta(signal?: AbortSignal): Promise<MetaResponse> {
  return fetch("/api/meta", { signal }).then((res) => parse<MetaResponse>(res));
}

/** Search by title, artist or album. An empty query returns the most popular songs. */
export async function searchSongs(
  query: string,
  options: { indianOnly?: boolean; limit?: number; signal?: AbortSignal } = {},
): Promise<Song[]> {
  const params = new URLSearchParams({ q: query });
  if (options.indianOnly) params.set("indian", "1");
  if (options.limit) params.set("limit", String(options.limit));
  const res = await fetch(`/api/songs?${params}`, { signal: options.signal });
  return (await parse<SongSearchResponse>(res)).songs;
}

export function fetchSimilar(request: SimilarRequest, signal?: AbortSignal): Promise<SimilarResponse> {
  return post<SimilarResponse>("/api/similar", request, signal);
}

export function fetchPairs(request: PairsRequest, signal?: AbortSignal): Promise<PairsResponse> {
  return post<PairsResponse>("/api/pairs", request, signal);
}

export function fetchCloud(
  options: { indianOnly?: boolean; limit?: number; signal?: AbortSignal } = {},
): Promise<CloudResponse> {
  const params = new URLSearchParams();
  if (options.indianOnly) params.set("indian", "1");
  if (options.limit) params.set("limit", String(options.limit));
  return fetch(`/api/cloud?${params}`, { signal: options.signal }).then((res) => parse<CloudResponse>(res));
}
