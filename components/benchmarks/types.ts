/** Messages between the benchmarks page and its Web Worker. */

export interface RunRequest {
  runId: number;
  /** K for the time-against-n experiment. */
  K: number;
  /** T for every experiment. */
  T: number;
}

/** One measurement of both closest-pair methods on the same points. */
export interface PairsRow {
  n: number;
  K: number;
  bruteMs: number;
  dcMs: number;
  bruteDistances: number;
  dcDistances: number;
  /** Both methods returned the same T distances. */
  match: boolean;
}

/** One measurement of k-d tree queries against a linear scan. */
export interface TreeRow {
  n: number;
  K: number;
  queries: number;
  /** Mean number of tree nodes visited per query. */
  meanVisited: number;
  buildMs: number;
  /** Every query returned the same distances as a linear scan. */
  match: boolean;
}

export type WorkerMessage =
  | { type: "step"; runId: number; index: number; total: number; label: string }
  | { type: "sizes"; runId: number; row: PairsRow }
  | { type: "dimensions"; runId: number; row: PairsRow }
  | { type: "tree"; runId: number; row: TreeRow }
  | { type: "done"; runId: number; totalMs: number }
  | { type: "failed"; runId: number; message: string };

export const SIZES = [1000, 2000, 4000, 8000, 16000] as const;
export const DIMENSIONS = [2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export const DIMENSION_N = 4000;
export const TREE_N = 16000;
export const TREE_QUERIES = 200;
export const SEED = 20261208;
