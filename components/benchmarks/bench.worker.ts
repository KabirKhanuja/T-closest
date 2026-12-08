/**
 * Runs the benchmarks off the main thread so the page stays responsive.
 * Uses the same algorithm modules as the rest of the site.
 */
import { closestPairsBrute, closestPairsDC, type PairsResult } from "../../lib/algo/closestPairs";
import { KdTree, nearestBrute } from "../../lib/algo/kdtree";

import {
  DIMENSION_N,
  DIMENSIONS,
  SEED,
  SIZES,
  TREE_N,
  TREE_QUERIES,
  type PairsRow,
  type RunRequest,
  type TreeRow,
  type WorkerMessage,
} from "./types";

const scope = self as unknown as {
  postMessage(message: WorkerMessage): void;
  onmessage: ((event: MessageEvent<RunRequest>) => void) | null;
};

/** Small seeded generator, so every run measures the same points. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function uniformPoints(n: number, K: number, seed: number): Float64Array {
  const rand = mulberry32(seed);
  const X = new Float64Array(n * K);
  for (let i = 0; i < X.length; i++) X[i] = rand();
  return X;
}

function sameDistances(p: PairsResult, q: PairsResult): boolean {
  if (p.pairs.length !== q.pairs.length) return false;
  for (let i = 0; i < p.pairs.length; i++) {
    if (Math.abs(p.pairs[i].dist - q.pairs[i].dist) > 1e-9) return false;
  }
  return true;
}

/**
 * Time a fast function. Browser timers are deliberately coarse, so one call
 * is repeated until a batch lasts long enough to measure, and the best of
 * three batch averages is reported.
 */
function timeFast<R>(work: () => R): { ms: number; result: R } {
  let start = performance.now();
  const result = work();
  const single = performance.now() - start;
  const reps = Math.max(1, Math.min(200, Math.ceil(20 / Math.max(single, 0.05))));
  let best = Infinity;
  for (let batch = 0; batch < 3; batch++) {
    start = performance.now();
    for (let r = 0; r < reps; r++) work();
    best = Math.min(best, (performance.now() - start) / reps);
  }
  return { ms: best, result };
}

function measurePairs(n: number, K: number, T: number): PairsRow {
  const X = uniformPoints(n, K, SEED + n * 31 + K);
  const dc = timeFast(() => closestPairsDC(X, n, K, T));

  let bruteMs = Infinity;
  let brute: PairsResult | null = null;
  const repeats = n <= 2000 ? 3 : 1;
  for (let r = 0; r < repeats; r++) {
    const start = performance.now();
    brute = closestPairsBrute(X, n, K, T);
    bruteMs = Math.min(bruteMs, performance.now() - start);
  }

  return {
    n,
    K,
    bruteMs,
    dcMs: dc.ms,
    bruteDistances: brute!.distanceComputations,
    dcDistances: dc.result.distanceComputations,
    match: sameDistances(dc.result, brute!),
  };
}

function measureTree(n: number, K: number, T: number): TreeRow {
  const X = uniformPoints(n, K, SEED + 7919 * K);
  const start = performance.now();
  const tree = new KdTree(X, n, K);
  const buildMs = performance.now() - start;

  const rand = mulberry32(SEED ^ (K * 2654435761));
  const q = new Float64Array(K);
  let visited = 0;
  let match = true;
  for (let i = 0; i < TREE_QUERIES; i++) {
    for (let k = 0; k < K; k++) q[k] = rand();
    const got = tree.nearest(q, T);
    const want = nearestBrute(X, n, K, q, T);
    visited += got.nodesVisited;
    if (got.neighbours.length !== want.neighbours.length) match = false;
    else {
      for (let j = 0; j < want.neighbours.length; j++) {
        if (Math.abs(got.neighbours[j].dist - want.neighbours[j].dist) > 1e-9) match = false;
      }
    }
  }
  return { n, K, queries: TREE_QUERIES, meanVisited: visited / TREE_QUERIES, buildMs, match };
}

interface Step {
  label: string;
  run: () => WorkerMessage;
}

function plan(request: RunRequest): Step[] {
  const { runId, K, T } = request;
  const steps: Step[] = [];
  const size = (n: number): Step => ({
    label: `Closest pairs, n = ${n.toLocaleString("en-US")}, K = ${K}`,
    run: () => ({ type: "sizes", runId, row: measurePairs(n, K, T) }),
  });

  // Quick results first, the slowest measurement last.
  for (const n of SIZES.slice(0, 4)) steps.push(size(n));
  for (const k of DIMENSIONS) {
    steps.push({
      label: `k-d tree queries, K = ${k}`,
      run: () => ({ type: "tree", runId, row: measureTree(TREE_N, k, T) }),
    });
  }
  for (const k of DIMENSIONS) {
    steps.push({
      label: `Closest pairs, n = ${DIMENSION_N.toLocaleString("en-US")}, K = ${k}`,
      run: () => ({ type: "dimensions", runId, row: measurePairs(DIMENSION_N, k, T) }),
    });
  }
  steps.push(size(SIZES[4]));
  return steps;
}

scope.onmessage = (event) => {
  const request = event.data;
  const { runId } = request;
  try {
    const started = performance.now();

    // Let the JavaScript engine compile the hot loops before anything is timed.
    const warm = uniformPoints(600, 3, 1);
    for (let i = 0; i < 4; i++) {
      closestPairsDC(warm, 600, 3, 5);
      closestPairsBrute(warm, 600, 3, 5);
    }

    const steps = plan(request);
    steps.forEach((step, index) => {
      scope.postMessage({ type: "step", runId, index, total: steps.length, label: step.label });
      scope.postMessage(step.run());
    });
    scope.postMessage({ type: "done", runId, totalMs: performance.now() - started });
  } catch (err) {
    scope.postMessage({ type: "failed", runId, message: err instanceof Error ? err.message : String(err) });
  }
};
