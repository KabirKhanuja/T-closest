/**
 * T closest pairs among n points in K dimensions.
 *
 * Points live in one flat Float64Array X of length n*K.
 * Point i occupies X[i*K] .. X[i*K + K - 1].
 * Internally all distances are SQUARED: the ordering is the same and it saves
 * a square root per comparison.
 */
import { BoundedHeap, type HeapEntry } from "./heap";

export interface PairsResult {
  /** Ascending by distance. Each pair has a < b. */
  pairs: HeapEntry[];
  /** How many point-to-point distances were computed. */
  distanceComputations: number;
}

/* ---------------------------------------------------------------------- *
 * Brute force: every pair. Theta(n^2 * K) time.
 * ---------------------------------------------------------------------- */
export function closestPairsBrute(X: Float64Array, n: number, K: number, T: number): PairsResult {
  const heap = new BoundedHeap(T);
  let count = 0;
  for (let i = 0; i < n; i++) {
    const a = i * K;
    for (let j = i + 1; j < n; j++) {
      const b = j * K;
      let s = 0;
      for (let k = 0; k < K; k++) {
        const diff = X[a + k] - X[b + k];
        s += diff * diff;
      }
      count++;
      heap.offer(s, i, j);
    }
  }
  return { pairs: heap.sorted(), distanceComputations: count };
}

/* ---------------------------------------------------------------------- *
 * Divide and conquer.
 *
 * solve(lo, hi)
 *   The points are sorted by coordinate 0. Split them at the median, solve
 *   both halves, then look for pairs that cross the dividing plane. Only
 *   points within delta of the plane can matter, where delta is the T-th
 *   best distance found so far (heap.bound()).
 *
 * cross(L, R, d)
 *   Report pairs (l, r) with l in L and r in R. These points already sit in
 *   a thin slab along coordinates 0..d-1, so this is the same problem with
 *   one coordinate fewer. Split on coordinate d and repeat. On the last
 *   coordinate, sort and sweep: that is the strip scan from the 2D algorithm.
 *
 * Keeping L and R separate means each pair is examined across exactly one
 * dividing plane, so no pair is ever reported twice.
 * ---------------------------------------------------------------------- */
const BASE = 3; // at most 3 points: compare them directly
const SMALL_CROSS = 24; // this few candidate pairs: compare them directly

export function closestPairsDC(X: Float64Array, n: number, K: number, T: number): PairsResult {
  const heap = new BoundedHeap(T);
  let count = 0;

  function consider(i: number, j: number): void {
    const a = i * K, b = j * K;
    let s = 0;
    for (let k = 0; k < K; k++) {
      const diff = X[a + k] - X[b + k];
      s += diff * diff;
    }
    count++;
    if (i < j) heap.offer(s, i, j);
    else heap.offer(s, j, i);
  }

  const byCoord = (d: number) => (p: number, q: number) => X[p * K + d] - X[q * K + d];

  function bruteCross(L: number[], R: number[]): void {
    for (let i = 0; i < L.length; i++) {
      for (let j = 0; j < R.length; j++) consider(L[i], R[j]);
    }
  }

  /** Last coordinate: sort both sides and slide a window of height 2*delta. */
  function sweep(L: number[], R: number[], d: number): void {
    L.sort(byCoord(d));
    R.sort(byCoord(d));
    let start = 0;
    for (let i = 0; i < L.length; i++) {
      const c = X[L[i] * K + d];
      while (start < R.length) {
        const below = c - X[R[start] * K + d];
        if (below > 0 && below * below > heap.bound()) start++;
        else break;
      }
      for (let j = start; j < R.length; j++) {
        const above = X[R[j] * K + d] - c;
        if (above > 0 && above * above > heap.bound()) break;
        consider(L[i], R[j]);
      }
    }
  }

  function cross(L: number[], R: number[], d: number): void {
    if (L.length === 0 || R.length === 0) return;
    if (L.length * R.length <= SMALL_CROSS || d >= K) { bruteCross(L, R); return; }
    if (d === K - 1) { sweep(L, R, d); return; }

    // Median of coordinate d over both sides together.
    const all = new Float64Array(L.length + R.length);
    for (let i = 0; i < L.length; i++) all[i] = X[L[i] * K + d];
    for (let i = 0; i < R.length; i++) all[L.length + i] = X[R[i] * K + d];
    all.sort();
    const m = all[all.length >> 1];

    const L1: number[] = [], L2: number[] = [], R1: number[] = [], R2: number[] = [];
    for (const p of L) (X[p * K + d] < m ? L1 : L2).push(p);
    for (const p of R) (X[p * K + d] < m ? R1 : R2).push(p);

    // Coordinate d does not separate these points. Move to the next one.
    if (L1.length + R1.length === 0) { cross(L, R, d + 1); return; }

    cross(L1, R1, d);
    cross(L2, R2, d);

    // Pairs that straddle the plane x_d = m. Both ends must lie within delta
    // of that plane, which makes this a problem one dimension lower.
    let bound = heap.bound();
    const L1m: number[] = [], R2m: number[] = [];
    for (const p of L1) { const c = m - X[p * K + d]; if (c * c <= bound) L1m.push(p); }
    for (const p of R2) { const c = X[p * K + d] - m; if (c * c <= bound) R2m.push(p); }
    cross(L1m, R2m, d + 1);

    bound = heap.bound();
    const L2m: number[] = [], R1m: number[] = [];
    for (const p of L2) { const c = X[p * K + d] - m; if (c * c <= bound) L2m.push(p); }
    for (const p of R1) { const c = m - X[p * K + d]; if (c * c <= bound) R1m.push(p); }
    cross(L2m, R1m, d + 1);
  }

  const ids = new Int32Array(n);
  for (let i = 0; i < n; i++) ids[i] = i;
  ids.sort(byCoord(0));

  function solve(lo: number, hi: number): void {
    if (hi - lo <= BASE) {
      for (let i = lo; i < hi; i++) {
        for (let j = i + 1; j < hi; j++) consider(ids[i], ids[j]);
      }
      return;
    }
    const mid = (lo + hi) >> 1;
    const plane = X[ids[mid] * K];
    solve(lo, mid);
    solve(mid, hi);

    const bound = heap.bound();
    const L: number[] = [], R: number[] = [];
    for (let i = mid - 1; i >= lo; i--) {
      const c = plane - X[ids[i] * K];
      if (c * c > bound) break;
      L.push(ids[i]);
    }
    for (let i = mid; i < hi; i++) {
      const c = X[ids[i] * K] - plane;
      if (c * c > bound) break;
      R.push(ids[i]);
    }
    cross(L, R, 1);
  }

  if (T > 0) solve(0, n);
  return { pairs: heap.sorted(), distanceComputations: count };
}
