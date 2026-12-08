# T-Closest: K-Dimensional Proximity Analysis

Course project for CS3212 Design and Analysis of Algorithms.

The closest pair of points problem, taught in class for the plane, extended in two directions:

- **K dimensions** instead of 2
- the **T closest pairs** instead of 1

and applied to a real task: finding similar songs and duplicate songs in a library of 15,000 tracks
(1,930 of them Indian and Indian film music). Each song is a point whose coordinates are Spotify's nine
audio features.

## Run it

Needs Node.js 20 or newer.

```bash
npm install
npm run dev        # then open http://localhost:3000
```

Other commands:

```bash
npm test           # algorithm and library tests (Vitest)
npm run typecheck  # TypeScript
npm run lint       # ESLint
npm run build && npm start   # production build
```

The Spotify players on the site need an internet connection. Everything else works offline.

## The pages

| Page | What it shows |
|---|---|
| `/` Find songs | Search a song, get the T most similar songs with a similarity percentage and a feature-by-feature comparison. A 3D view replays the real search path of the k-d tree. |
| `/duplicates` | The T closest pairs in the whole library, found by divide and conquer, checked against brute force. |
| `/algorithm` | How it works: the 2D board algorithm animated step by step, then the extension to K dimensions, the heap for T pairs, and the k-d tree. |
| `/benchmarks` | Live timings in the browser, and the complexity analysis. |

## Where the algorithms are

All algorithm code is plain TypeScript in `lib/algo/`, with no dependencies.

| File | What it is |
|---|---|
| `lib/algo/closestPair2d.ts` | The classic algorithm from class (K = 2, T = 1), recording each step for the animation. O(n log n). |
| `lib/algo/closestPairs.ts` | T closest pairs in K dimensions: brute force, and divide and conquer. |
| `lib/algo/heap.ts` | Bounded max-heap that keeps the best T candidates. Its root replaces `t` from the board. |
| `lib/algo/kdtree.ts` | k-d tree for the T nearest neighbours of one point, plus a linear scan baseline. |
| `lib/algo/unionFind.ts` | Union-find, used to merge matching pairs into groups. |

The rest:

- `lib/features.ts` describes the nine dimensions and the similarity formula.
- `lib/server/library.ts` loads the songs, scales the features, and answers the API requests.
- `app/api/*` are the backend routes (`/api/songs`, `/api/similar`, `/api/pairs`, `/api/cloud`, `/api/meta`).
- `tests/` checks divide and conquer and the k-d tree against brute force on random, clustered and
  duplicate-heavy inputs, in 1 to 9 dimensions.

## The idea in short

**In the plane (from class).** Sort by x, split at the median, solve both halves to get d₁ and d₂, let
t = min(d₁, d₂). A closer pair can only lie within t of the cut. In that strip, sorted by y, each point
needs comparing with at most 7 others. T(n) = 2T(n/2) + O(n) = O(n log n).

**K dimensions.** The cut becomes a plane and the strip becomes a slab of thickness 2t. The points in the
slab are close along the first coordinate, so finding the cross pairs among them is the same problem with
one coordinate fewer. Recurse until one coordinate is left, then sort and sweep.
T(n, K) ≤ 2T(n/2, K) + T(n, K−1), which gives O(n log^K n) for this implementation. Bentley and Shamos
(1976) showed O(n log n) is achievable for any fixed K.

**T pairs.** Keep the best T pairs in a max-heap of size T. The largest distance in the heap takes the
place of t. With T = 1 this is exactly the algorithm from class.

**One song against the rest.** A k-d tree splits the points on one coordinate per level. A search goes
down to the query's region first and enters another branch only if its splitting plane is closer than the
T-th best match so far.

**Similarity percentage.** Every feature is scaled to the range 0 to 1, so the largest possible distance
between two songs in K dimensions is √K. Similarity = 1 − distance / √K.

**Limits.** The guarantees are for T = 1. As K grows, distances between points bunch together, the slab
excludes less, and both methods drift toward brute force. The benchmarks page measures this.

## Data

`data/songs.json` is built by `scripts/build_dataset.py` from the public
[Spotify Tracks Dataset](https://huggingface.co/datasets/maharshipandya/spotify-tracks-dataset)
(114,000 tracks with Spotify audio features, collected in 2022). The script keeps every track tagged
`indian` or `pop-film`, then fills up to 15,000 with the most popular remaining tracks. Songs released
after late 2022 are not in the library.

Each feature is scaled using its 1st and 99th percentiles as the ends of the scale, so a few extreme
tracks do not squash the rest.

## References

- Cormen, Leiserson, Rivest, Stein. *Introduction to Algorithms*, 3rd ed., section 33.4.
- Kleinberg, Tardos. *Algorithm Design*, section 5.4.
- Bentley, Shamos. Divide-and-conquer in multidimensional space. STOC 1976.
- Bentley. Multidimensional binary search trees used for associative searching. CACM 1975.
