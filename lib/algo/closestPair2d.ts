/**
 * The classic closest pair algorithm in the plane (K = 2, T = 1), exactly as
 * taught on the board, instrumented to record every step.
 *
 * The algorithm runs once and returns a list of steps. Each step carries
 * everything needed to draw it, so the animation can play, pause and scrub
 * without re-running anything.
 *
 * The y-sorted order is produced by merging the two halves' lists, as in
 * merge sort. That is what keeps the combine step linear and gives
 *   T(n) = 2T(n/2) + O(n) = O(n log n).
 */
export interface Point2 {
  x: number;
  y: number;
}

export interface Best {
  d: number;
  /** Indices into the x-sorted point array, or -1 when there is no pair yet. */
  a: number;
  b: number;
}

interface StepBase {
  /** The subproblem is the x-sorted points lo..hi-1. */
  lo: number;
  hi: number;
  depth: number;
  /** Distance computations made so far, including this step. */
  comparisons: number;
  /** Best pair known for this subproblem at this moment, if any. */
  best: Best | null;
}

export type Step =
  | (StepBase & { type: "start" })
  | (StepBase & { type: "divide"; mid: number; midX: number })
  | (StepBase & { type: "base" })
  | (StepBase & {
      type: "strip";
      midX: number;
      /** t = min(d1, d2) */
      t: number;
      left: Best;
      right: Best;
      /** Points within t of the cut, sorted by y. */
      strip: number[];
    })
  | (StepBase & {
      type: "check";
      midX: number;
      t: number;
      strip: number[];
      pair: [number, number];
      d: number;
      better: boolean;
    })
  | (StepBase & { type: "done"; midX?: number })
  | (StepBase & { type: "final" });

export interface Recording {
  /** The input points, sorted by x. Step indices refer to this array. */
  points: Point2[];
  steps: Step[];
}

export function recordClosestPair(input: ReadonlyArray<Point2>): Recording {
  const P = input.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const n = P.length;
  const steps: Step[] = [];
  let comparisons = 0;

  const dist = (i: number, j: number) => Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y);

  steps.push({ type: "start", lo: 0, hi: n, depth: 0, comparisons: 0, best: null });
  if (n < 2) return { points: P, steps };

  function rec(lo: number, hi: number, depth: number): { best: Best; byY: number[] } {
    let best: Best = { d: Infinity, a: -1, b: -1 };

    if (hi - lo <= 3) {
      for (let i = lo; i < hi; i++) {
        for (let j = i + 1; j < hi; j++) {
          const d = dist(i, j);
          comparisons++;
          if (d < best.d) best = { d, a: i, b: j };
        }
      }
      const byY: number[] = [];
      for (let i = lo; i < hi; i++) byY.push(i);
      byY.sort((p, q) => P[p].y - P[q].y);
      steps.push({ type: "base", lo, hi, depth, comparisons, best });
      return { best, byY };
    }

    const mid = (lo + hi) >> 1;
    const midX = (P[mid - 1].x + P[mid].x) / 2;
    steps.push({ type: "divide", lo, hi, mid, midX, depth, comparisons, best: null });

    const L = rec(lo, mid, depth + 1);
    const R = rec(mid, hi, depth + 1);
    best = L.best.d <= R.best.d ? L.best : R.best;

    // Merge the two y-sorted lists.
    const byY: number[] = [];
    let a = 0, b = 0;
    while (a < L.byY.length || b < R.byY.length) {
      if (b >= R.byY.length || (a < L.byY.length && P[L.byY[a]].y <= P[R.byY[b]].y)) byY.push(L.byY[a++]);
      else byY.push(R.byY[b++]);
    }

    const t = best.d;
    const strip = byY.filter((k) => Math.abs(P[k].x - midX) < t);
    steps.push({ type: "strip", lo, hi, midX, depth, comparisons, t, left: L.best, right: R.best, strip, best });

    for (let i = 0; i < strip.length; i++) {
      for (let j = i + 1; j < strip.length && P[strip[j]].y - P[strip[i]].y < best.d; j++) {
        const d = dist(strip[i], strip[j]);
        comparisons++;
        const better = d < best.d;
        if (better) best = { d, a: strip[i], b: strip[j] };
        steps.push({
          type: "check", lo, hi, midX, depth, comparisons, t, strip,
          pair: [strip[i], strip[j]], d, better, best,
        });
      }
    }

    if (depth === 0) steps.push({ type: "final", lo, hi, depth, comparisons, best });
    else steps.push({ type: "done", lo, hi, midX, depth, comparisons, best });
    return { best, byY };
  }

  const top = rec(0, n, 0);
  if (steps[steps.length - 1].type !== "final") {
    steps.push({ type: "final", lo: 0, hi: n, depth: 0, comparisons, best: top.best });
  }
  return { points: P, steps };
}
