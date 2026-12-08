/**
 * k-d tree for "T nearest neighbours of one query point".
 *
 * The tree is stored implicitly in one array. ids[lo..hi) is a subtree, its
 * root is the median element ids[mid], and axis[mid] is the coordinate that
 * node splits on. Everything left of mid has a smaller or equal value on that
 * coordinate, everything right of mid a larger or equal one.
 *
 * Build: O(n log^2 n) (one sort per level).
 * Query: go down the side of the split the query is on first. Enter the other
 *        side only if the splitting plane is closer than the T-th best match
 *        found so far.
 */
import { BoundedHeap } from "./heap";

export interface Neighbour {
  id: number;
  dist: number;
}

export interface NearestResult {
  /** Ascending by distance. */
  neighbours: Neighbour[];
  /** How many tree nodes (points) the search looked at. */
  nodesVisited: number;
  /** The points in the order the search visited them. Only when asked for. */
  visitOrder?: number[];
}

export interface NearestOptions {
  /** A point index to leave out, usually the query song itself. */
  exclude?: number;
  /** Record the visit order (used by the search animation). */
  trace?: boolean;
}

export class KdTree {
  readonly ids: Int32Array;
  readonly axis: Uint8Array;

  constructor(
    public readonly X: Float64Array,
    public readonly n: number,
    public readonly K: number,
  ) {
    this.ids = new Int32Array(n);
    this.axis = new Uint8Array(n);
    for (let i = 0; i < n; i++) this.ids[i] = i;
    this.build(0, n, 0);
  }

  private build(lo: number, hi: number, depth: number): void {
    if (hi - lo <= 0) return;
    const { X, K } = this;
    const ax = depth % K;
    this.ids.subarray(lo, hi).sort((p, q) => X[p * K + ax] - X[q * K + ax]);
    const mid = (lo + hi) >> 1;
    this.axis[mid] = ax;
    this.build(lo, mid, depth + 1);
    this.build(mid + 1, hi, depth + 1);
  }

  nearest(q: ArrayLike<number>, T: number, options: NearestOptions = {}): NearestResult {
    const { X, K, ids, axis } = this;
    const exclude = options.exclude ?? -1;
    const order: number[] | undefined = options.trace ? [] : undefined;
    const heap = new BoundedHeap(T);
    let visited = 0;

    const search = (lo: number, hi: number): void => {
      if (lo >= hi) return;
      const mid = (lo + hi) >> 1;
      const id = ids[mid];
      const base = id * K;
      visited++;
      if (order) order.push(id);

      if (id !== exclude) {
        let s = 0;
        for (let k = 0; k < K; k++) {
          const diff = q[k] - X[base + k];
          s += diff * diff;
        }
        heap.offer(s, id, -1);
      }

      const gap = q[axis[mid]] - X[base + axis[mid]];
      if (gap < 0) {
        search(lo, mid);
        if (gap * gap <= heap.bound()) search(mid + 1, hi);
      } else {
        search(mid + 1, hi);
        if (gap * gap <= heap.bound()) search(lo, mid);
      }
    };

    if (T > 0) search(0, this.n);

    return {
      neighbours: heap.sorted().map((p) => ({ id: p.a, dist: p.dist })),
      nodesVisited: visited,
      visitOrder: order,
    };
  }
}

/** Linear scan baseline for the same question. Theta(n * K). */
export function nearestBrute(
  X: Float64Array,
  n: number,
  K: number,
  q: ArrayLike<number>,
  T: number,
  exclude = -1,
): NearestResult {
  const heap = new BoundedHeap(T);
  let visited = 0;
  for (let i = 0; i < n; i++) {
    if (i === exclude) continue;
    const base = i * K;
    let s = 0;
    for (let k = 0; k < K; k++) {
      const diff = q[k] - X[base + k];
      s += diff * diff;
    }
    visited++;
    heap.offer(s, i, -1);
  }
  return {
    neighbours: heap.sorted().map((p) => ({ id: p.a, dist: p.dist })),
    nodesVisited: visited,
  };
}
