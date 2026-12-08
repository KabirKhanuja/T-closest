/**
 * Shapes shared by the API routes and the pages that call them.
 * Safe to import from both server and client code.
 */
import type { FeatureKey } from "./features";

export interface Song {
  /** Position in the library. This is the id the API uses. */
  index: number;
  /** Spotify track id, for https://open.spotify.com/embed/track/{spotifyId} */
  spotifyId: string;
  name: string;
  artists: string;
  album: string;
  genre: string;
  /** Spotify popularity, 0 to 100. */
  popularity: number;
  /** Tagged as Indian or Indian film music in the dataset. */
  indian: boolean;
  /** Raw feature values, in the order of FEATURES. */
  values: number[];
  /** The same features scaled to [0, 1]. These are the coordinates. */
  norm: number[];
}

/** How two songs compare on one feature. */
export interface FeatureComparison {
  key: FeatureKey;
  /** Was this feature one of the K dimensions used for the distance? */
  used: boolean;
  /** Raw values of the two songs. */
  a: number;
  b: number;
  /** Scaled values of the two songs. */
  aNorm: number;
  bNorm: number;
  /** 1 - |aNorm - bNorm|. 1 means identical on this feature. */
  match: number;
}

/* ---------------------------- GET /api/meta ---------------------------- */
export interface MetaResponse {
  songs: number;
  indianSongs: number;
}

/* --------------------------- GET /api/songs ---------------------------- */
// Query string: q (text), indian=1 (only Indian songs), limit (default 8, max 25)
export interface SongSearchResponse {
  songs: Song[];
}

/* -------------------------- POST /api/similar -------------------------- */
export interface SimilarRequest {
  /** Library index of the query song. Give this or `vector`. */
  songIndex?: number;
  /** A made-up point: nine scaled values in [0, 1], in the order of FEATURES. */
  vector?: number[];
  /** Which features count. Their number is K. */
  features: FeatureKey[];
  /** How many neighbours to return, 1 to 50. */
  t: number;
  /** Search only Indian songs. */
  indianOnly?: boolean;
}

export interface SimilarMatch {
  song: Song;
  distance: number;
  /** In [0, 1]. Multiply by 100 for a percentage. */
  similarity: number;
  /** All nine features, most alike first among the used ones. */
  comparison: FeatureComparison[];
}

export interface SimilarResponse {
  /** The query song, or null for a made-up point. */
  query: Song | null;
  /** The scaled coordinates of the query, all nine features. */
  queryNorm: number[];
  features: FeatureKey[];
  K: number;
  results: SimilarMatch[];
  stats: {
    /** Songs in the searched set. */
    n: number;
    /** Tree nodes the k-d tree search looked at. */
    nodesVisited: number;
    /** What a linear scan has to look at. */
    linearScan: number;
    /** Time to build the tree for this feature set (0 if it was cached). */
    treeBuildMs: number;
    queryMs: number;
    /** The k-d tree answer was checked against a full linear scan. */
    matchesBruteForce: boolean;
  };
  /**
   * The real order in which the k-d tree visited songs, for the animation.
   * Long traces are thinned evenly to at most 700 entries.
   */
  trace: {
    /** Library index of each visited song. */
    indices: number[];
    /** Their scaled coordinates, nine per song, flattened. */
    norm: number[];
    /** Length of the full trace before thinning. */
    total: number;
  };
}

/* --------------------------- POST /api/pairs --------------------------- */
export interface PairsRequest {
  features: FeatureKey[];
  /** How many closest pairs to return, 1 to 200. */
  t: number;
  indianOnly?: boolean;
  /** Also run brute force and compare. Default true. */
  compare?: boolean;
}

export interface SongPair {
  a: Song;
  b: Song;
  distance: number;
  similarity: number;
  comparison: FeatureComparison[];
}

export interface PairsResponse {
  features: FeatureKey[];
  K: number;
  /** Songs in the searched set. */
  n: number;
  /** n(n-1)/2 */
  totalPairs: number;
  /** Ascending by distance. */
  pairs: SongPair[];
  /**
   * Connected groups among the returned pairs, found with union-find.
   * Each group lists library indices. Only groups of three or more are
   * interesting, but groups of two are included as well.
   */
  groups: number[][];
  stats: {
    divideAndConquer: { ms: number; distanceComputations: number };
    bruteForce: { ms: number; distanceComputations: number } | null;
    /** Both methods returned the same distances. Null if brute force was skipped. */
    resultsMatch: boolean | null;
  };
}

/* --------------------------- GET /api/cloud ---------------------------- */
// Query string: indian=1 (only Indian songs), limit (default 1500, max 4000)
// An even sample of the library, for scatter plots and the point cloud.
export interface CloudResponse {
  /** Songs in the set the sample was drawn from. */
  n: number;
  points: {
    index: number;
    name: string;
    artists: string;
    indian: boolean;
    norm: number[];
  }[];
}

export interface ApiError {
  error: string;
}
