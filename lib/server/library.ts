/**
 * The song library and everything the API routes do with it.
 * Server only: reads data/songs.json from disk and keeps it in memory.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { closestPairsBrute, closestPairsDC } from "../algo/closestPairs";
import { KdTree, nearestBrute } from "../algo/kdtree";
import { groupPairs } from "../algo/unionFind";
import { FEATURE_COUNT, FEATURE_KEYS, similarityFromDistance, type FeatureKey } from "../features";
import type {
  CloudResponse,
  FeatureComparison,
  MetaResponse,
  PairsRequest,
  PairsResponse,
  SimilarRequest,
  SimilarResponse,
  Song,
} from "../types";

/** Thrown for requests the caller can fix. Routes turn it into a 400. */
export class BadRequest extends Error {}

interface Library {
  songs: Song[];
  indianCount: number;
  /** Lower-cased "name artists album" per song, for search. */
  haystack: string[];
  lowerNames: string[];
}

type RawSong = [string, string, string, string, string, number, number, ...number[]];

const F = FEATURE_COUNT;
const MAX_TRACE = 700;

/* ------------------------------ loading ------------------------------ */

function percentile(sorted: number[], p: number): number {
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function loadLibrary(): Library {
  const file = path.join(process.cwd(), "data", "songs.json");
  const raw = JSON.parse(readFileSync(file, "utf8")) as { features: string[]; songs: RawSong[] };

  if (raw.features.join() !== FEATURE_KEYS.join()) {
    throw new Error("data/songs.json feature order does not match lib/features.ts");
  }

  // Scale every feature to [0, 1]. The 1st and 99th percentiles are used as
  // the ends of the scale so a handful of extreme tracks cannot squash
  // everyone else into a corner.
  const lows: number[] = [], highs: number[] = [];
  for (let k = 0; k < F; k++) {
    const column = raw.songs.map((s) => s[7 + k] as number).sort((a, b) => a - b);
    lows.push(percentile(column, 0.01));
    highs.push(percentile(column, 0.99));
  }

  const songs: Song[] = raw.songs.map((s, index) => {
    const values = s.slice(7) as number[];
    const norm = values.map((v, k) => {
      const span = highs[k] - lows[k];
      const scaled = span > 0 ? (v - lows[k]) / span : 0;
      return Math.round(Math.max(0, Math.min(1, scaled)) * 10000) / 10000;
    });
    return {
      index,
      spotifyId: s[0],
      name: s[1],
      artists: s[2],
      album: s[3],
      genre: s[4],
      popularity: s[5],
      indian: s[6] === 1,
      values,
      norm,
    };
  });

  return {
    songs,
    indianCount: songs.filter((s) => s.indian).length,
    haystack: songs.map((s) => `${s.name} ${s.artists} ${s.album}`.toLowerCase()),
    lowerNames: songs.map((s) => s.name.toLowerCase()),
  };
}

// Kept on globalThis so hot reloads in development do not reload the file.
interface BruteEntry {
  ms: number;
  distanceComputations: number;
  distances: number[];
}

const globalStore = globalThis as unknown as {
  __tclosestLibrary?: Library;
  __tclosestIndexes?: Map<string, PointSet>;
  __tclosestBrute?: Map<string, BruteEntry>;
};

export function getLibrary(): Library {
  if (!globalStore.__tclosestLibrary) globalStore.__tclosestLibrary = loadLibrary();
  return globalStore.__tclosestLibrary;
}

/* --------------------------- point sets ------------------------------ */

/**
 * The library (or its Indian subset) projected onto a chosen set of features.
 * Row r of X is the song songIndex[r].
 */
interface PointSet {
  featureIdx: number[];
  K: number;
  n: number;
  songIndex: Int32Array;
  X: Float64Array;
  tree?: KdTree;
}

function parseFeatures(features: unknown): number[] {
  if (!Array.isArray(features)) throw new BadRequest("features must be a list of feature names");
  const picked = new Set<number>();
  for (const key of features) {
    const idx = FEATURE_KEYS.indexOf(key as FeatureKey);
    if (idx < 0) throw new BadRequest(`unknown feature: ${String(key)}`);
    picked.add(idx);
  }
  if (picked.size === 0) throw new BadRequest("pick at least one feature");
  return [...picked].sort((a, b) => a - b);
}

function parseCount(value: unknown, name: string, max: number): number {
  const t = Number(value);
  if (!Number.isInteger(t) || t < 1 || t > max) {
    throw new BadRequest(`${name} must be a whole number from 1 to ${max}`);
  }
  return t;
}

function getPointSet(featureIdx: number[], indianOnly: boolean): PointSet {
  const cache: Map<string, PointSet> = (globalStore.__tclosestIndexes ??= new Map<string, PointSet>());
  const key = `${featureIdx.join(",")}|${indianOnly ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit); // most recently used goes last
    return hit;
  }

  const { songs } = getLibrary();
  const rows = songs.filter((s) => !indianOnly || s.indian);
  const K = featureIdx.length;
  const X = new Float64Array(rows.length * K);
  const songIndex = new Int32Array(rows.length);
  rows.forEach((song, r) => {
    songIndex[r] = song.index;
    for (let k = 0; k < K; k++) X[r * K + k] = song.norm[featureIdx[k]];
  });

  const set: PointSet = { featureIdx, K, n: rows.length, songIndex, X };
  cache.set(key, set);
  if (cache.size > 32) cache.delete(cache.keys().next().value as string);
  return set;
}

/* ----------------------------- comparing ------------------------------ */

export function compareSongs(aNorm: number[], aValues: number[] | null, b: Song, featureIdx: number[]): FeatureComparison[] {
  const used = new Set(featureIdx);
  const rows: FeatureComparison[] = FEATURE_KEYS.map((key, k) => ({
    key,
    used: used.has(k),
    a: aValues ? aValues[k] : NaN,
    b: b.values[k],
    aNorm: aNorm[k],
    bNorm: b.norm[k],
    match: 1 - Math.abs(aNorm[k] - b.norm[k]),
  }));
  // Used features first, most alike first. Then the rest.
  return rows.sort((p, q) => Number(q.used) - Number(p.used) || q.match - p.match);
}

/* ------------------------------ search -------------------------------- */

export function searchSongs(query: string, indianOnly: boolean, limit: number): Song[] {
  const { songs, haystack, lowerNames } = getLibrary();
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const whole = words.join(" ");
  const scored: { song: Song; score: number }[] = [];

  for (let i = 0; i < songs.length; i++) {
    const song = songs[i];
    if (indianOnly && !song.indian) continue;
    if (words.length === 0) {
      scored.push({ song, score: song.popularity });
      continue;
    }
    const hay = haystack[i];
    if (!words.every((w) => hay.includes(w))) continue;
    const name = lowerNames[i];
    let score = song.popularity;
    if (name === whole) score += 400;
    else if (name.startsWith(whole)) score += 300;
    else if (name.includes(whole)) score += 200;
    else if (words.every((w) => name.includes(w))) score += 100;
    scored.push({ song, score });
  }

  scored.sort((p, q) => q.score - p.score || p.song.index - q.song.index);
  return scored.slice(0, limit).map((s) => s.song);
}

/* ------------------------------ similar ------------------------------- */

export function findSimilar(req: SimilarRequest): SimilarResponse {
  const { songs } = getLibrary();
  const featureIdx = parseFeatures(req.features);
  const t = parseCount(req.t, "t", 50);
  const indianOnly = Boolean(req.indianOnly);

  let query: Song | null = null;
  let queryNorm: number[];
  if (req.songIndex !== undefined && req.songIndex !== null) {
    const idx = Number(req.songIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= songs.length) throw new BadRequest("songIndex is out of range");
    query = songs[idx];
    queryNorm = query.norm;
  } else if (Array.isArray(req.vector) && req.vector.length === F) {
    queryNorm = req.vector.map((v) => {
      const x = Number(v);
      if (!Number.isFinite(x)) throw new BadRequest("vector must hold nine numbers");
      return Math.max(0, Math.min(1, x));
    });
  } else {
    throw new BadRequest("give songIndex, or vector with nine values");
  }

  const set = getPointSet(featureIdx, indianOnly);
  let treeBuildMs = 0;
  if (!set.tree) {
    const start = performance.now();
    set.tree = new KdTree(set.X, set.n, set.K);
    treeBuildMs = performance.now() - start;
  }

  // Row of the query song inside this point set, so it is not its own match.
  let exclude = -1;
  if (query && (!indianOnly || query.indian)) {
    // songIndex is ascending, so a binary search finds the row.
    let lo = 0, hi = set.n - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (set.songIndex[mid] === query.index) { exclude = mid; break; }
      if (set.songIndex[mid] < query.index) lo = mid + 1;
      else hi = mid - 1;
    }
  }

  const q = featureIdx.map((k) => queryNorm[k]);
  const start = performance.now();
  const found = set.tree.nearest(q, t, { exclude, trace: true });
  const queryMs = performance.now() - start;

  const check = nearestBrute(set.X, set.n, set.K, q, t, exclude);
  const matchesBruteForce =
    check.neighbours.length === found.neighbours.length &&
    check.neighbours.every((nb, i) => Math.abs(nb.dist - found.neighbours[i].dist) < 1e-9);

  const order = found.visitOrder ?? [];
  const stride = Math.max(1, Math.ceil(order.length / MAX_TRACE));
  const traceIndices: number[] = [];
  const traceNorm: number[] = [];
  for (let i = 0; i < order.length; i += stride) {
    const song = songs[set.songIndex[order[i]]];
    traceIndices.push(song.index);
    for (let k = 0; k < F; k++) traceNorm.push(song.norm[k]);
  }

  return {
    query,
    queryNorm,
    features: featureIdx.map((k) => FEATURE_KEYS[k]),
    K: set.K,
    results: found.neighbours.map((nb) => {
      const song = songs[set.songIndex[nb.id]];
      return {
        song,
        distance: nb.dist,
        similarity: similarityFromDistance(nb.dist, set.K),
        comparison: compareSongs(queryNorm, query ? query.values : null, song, featureIdx),
      };
    }),
    stats: {
      n: set.n,
      nodesVisited: found.nodesVisited,
      linearScan: check.nodesVisited,
      treeBuildMs,
      queryMs,
      matchesBruteForce,
    },
    trace: { indices: traceIndices, norm: traceNorm, total: order.length },
  };
}

/* ------------------------------- pairs -------------------------------- */

export function findClosestPairs(req: PairsRequest): PairsResponse {
  const { songs } = getLibrary();
  const featureIdx = parseFeatures(req.features);
  const t = parseCount(req.t, "t", 200);
  const indianOnly = Boolean(req.indianOnly);
  const compare = req.compare !== false;

  const set = getPointSet(featureIdx, indianOnly);

  const start = performance.now();
  const dc = closestPairsDC(set.X, set.n, set.K, t);
  const dcMs = performance.now() - start;

  let brute: PairsResponse["stats"]["bruteForce"] = null;
  let resultsMatch: boolean | null = null;
  if (compare) {
    const cache: Map<string, BruteEntry> = (globalStore.__tclosestBrute ??= new Map<string, BruteEntry>());
    const key = `${featureIdx.join(",")}|${indianOnly ? 1 : 0}|${t}`;
    let entry = cache.get(key);
    if (!entry) {
      const bruteStart = performance.now();
      const result = closestPairsBrute(set.X, set.n, set.K, t);
      entry = {
        ms: performance.now() - bruteStart,
        distanceComputations: result.distanceComputations,
        distances: result.pairs.map((p) => p.dist),
      };
      cache.set(key, entry);
      if (cache.size > 64) cache.delete(cache.keys().next().value as string);
    }
    brute = { ms: entry.ms, distanceComputations: entry.distanceComputations };
    resultsMatch =
      entry.distances.length === dc.pairs.length &&
      entry.distances.every((d, i) => Math.abs(d - dc.pairs[i].dist) < 1e-9);
  }

  const pairs = dc.pairs.map((p) => {
    const a = songs[set.songIndex[p.a]];
    const b = songs[set.songIndex[p.b]];
    return {
      a,
      b,
      distance: p.dist,
      similarity: similarityFromDistance(p.dist, set.K),
      comparison: compareSongs(a.norm, a.values, b, featureIdx),
    };
  });

  return {
    features: featureIdx.map((k) => FEATURE_KEYS[k]),
    K: set.K,
    n: set.n,
    totalPairs: (set.n * (set.n - 1)) / 2,
    pairs,
    groups: groupPairs(pairs.map((p) => [p.a.index, p.b.index] as const)),
    stats: {
      divideAndConquer: { ms: dcMs, distanceComputations: dc.distanceComputations },
      bruteForce: brute,
      resultsMatch,
    },
  };
}

/* ------------------------------- cloud -------------------------------- */

export function sampleCloud(indianOnly: boolean, limit: number): CloudResponse {
  const { songs } = getLibrary();
  const pool = songs.filter((s) => !indianOnly || s.indian);
  const stride = Math.max(1, pool.length / limit);
  const points: CloudResponse["points"] = [];
  for (let i = 0; i < pool.length && points.length < limit; i += stride) {
    const s = pool[Math.floor(i)];
    points.push({ index: s.index, name: s.name, artists: s.artists, indian: s.indian, norm: s.norm });
  }
  return { n: pool.length, points };
}

export function getMeta(): MetaResponse {
  const lib = getLibrary();
  return { songs: lib.songs.length, indianSongs: lib.indianCount };
}

export function getSong(index: number): Song | null {
  const { songs } = getLibrary();
  return Number.isInteger(index) && index >= 0 && index < songs.length ? songs[index] : null;
}
