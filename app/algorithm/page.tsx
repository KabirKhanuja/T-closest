import type { Metadata } from "next";
import Link from "next/link";

import Board from "@/components/algorithm/Board";
import HeapLab from "@/components/algorithm/HeapLab";
import KdTreeLab from "@/components/algorithm/KdTreeLab";
import SlabDiagram from "@/components/algorithm/SlabDiagram";
import StripProof from "@/components/algorithm/StripProof";
import styles from "@/components/algorithm/algo.module.css";

export const metadata: Metadata = { title: "Algorithm" };

export default function AlgorithmPage() {
  return (
    <>
      <header className={styles.intro}>
        <div className={`wrap ${styles.introGrid}`}>
          <h1 className={styles.introTitle}>How it works</h1>
          <div className={styles.introText}>
            <p>
              The project starts from the closest pair of points algorithm taught in class. It then makes
              two changes: the points get K coordinates instead of two, and the answer is the T closest
              pairs instead of one.
            </p>
            <nav aria-label="On this page">
              <ol className={styles.contents}>
                <li><a href="#board">The algorithm in the plane</a><span className={styles.tagClass}>taught in class</span></li>
                <li><a href="#strip">Why the strip is cheap</a><span className={styles.tagClass}>taught in class</span></li>
                <li><a href="#dimensions">From the plane to K dimensions</a><span className={styles.tagOurs}>our extension</span></li>
                <li><a href="#heap">From one pair to T pairs</a><span className={styles.tagOurs}>our extension</span></li>
                <li><a href="#kdtree">One song against the rest</a><span className={styles.tagOurs}>our extension</span></li>
              </ol>
            </nav>
          </div>
        </div>
      </header>

      {/* 1. The board */}
      <section id="board" className={styles.boardSection}>
        <div className="wrap">
          <div className={styles.boardHead}>
            <h2>Split the plane. Solve each half. Check the strip.</h2>
            <p>
              Sort the points by x and cut them at the median. Find the closest pair on each side, giving
              distances d<sub>1</sub> and d<sub>2</sub>. Let t = min(d<sub>1</sub>, d<sub>2</sub>). A closer
              pair can only exist across the cut, inside a strip of width 2t around it.
            </p>
          </div>
          <Board />
        </div>
      </section>

      {/* 2. Why the strip is cheap */}
      <section id="strip" className={styles.section}>
        <div className="wrap">
          <div className={styles.sectionHead}>
            <h2>Why the strip is cheap</h2>
            <p>
              The strip can hold many points, so comparing all of them with each other could cost as much
              as brute force. It does not, because of how the points in it are spaced.
            </p>
          </div>
          <StripProof />
        </div>
      </section>

      {/* 3. K dimensions */}
      <section id="dimensions" className={styles.sectionWash}>
        <div className="wrap">
          <div className={styles.dimGrid}>
            <div className={styles.dimText}>
              <h2>From the plane to K dimensions</h2>
              <p>
                Give every point K coordinates. Sort by the first coordinate and cut at the median, as
                before. The cut is now a plane, and the strip becomes a slab of thickness 2t around it.
              </p>
              <p>
                The points in the slab all have nearly the same first coordinate. Finding the close pairs
                among them is the same problem with one coordinate fewer. So the algorithm cuts the slab
                again on the second coordinate, and so on. When one coordinate is left, it sorts the
                points on it and sweeps a window, which is the strip scan from the board.
              </p>
            </div>
            <SlabDiagram />
          </div>

          <div className={styles.dimLower}>
            <div className={styles.formula}>
              <p>T(n, K) ≤ 2 T(n/2, K) + T(n, K − 1)</p>
              <p>T(n, 1) = O(n log n)</p>
              <p>T(n, K) = O(n log<sup>K</sup> n)</p>
              <p className={styles.formulaNote}>
                Two halves in K dimensions, plus one slab problem in K − 1 dimensions. Each extra
                coordinate costs one more factor of log n.
              </p>
            </div>

            <dl className={styles.code}>
              <div>
                <dt>solve(lo, hi)</dt>
                <dd>
                  The points are sorted by coordinate 0. Split them at the median and solve both halves.
                  Then collect the points within the bound of the cutting plane, keeping the left ones in
                  L and the right ones in R, and call cross(L, R, 1).
                </dd>
              </div>
              <div>
                <dt>cross(L, R, d)</dt>
                <dd>
                  Find pairs with one end in L and one in R. Split both sets at the median of coordinate
                  d. Handle the two lower parts together and the two upper parts together. For pairs that
                  straddle the new plane, keep only points within the bound of it and call cross again
                  with d + 1. On the last coordinate, sort and sweep.
                </dd>
              </div>
              <div>
                <dt>No pair twice</dt>
                <dd>
                  L and R are never mixed. A pair is compared only when its two ends are on opposite
                  sides of one particular cut, so the same pair cannot be reported twice. This matters
                  as soon as T is larger than 1.
                </dd>
              </div>
            </dl>
          </div>

          <div className={styles.honest}>
            <p>
              <strong>What we claim and what we do not.</strong> This method is due to Bentley and Shamos
              (1976). They also showed that a carefully chosen cut brings the cost down to O(n log n) for
              any fixed K. Our code uses the simple median cut, so its bound is O(n log<sup>K</sup> n).
            </p>
            <p>
              In the plane that is O(n log² n), because our general code sorts inside the sweep. The
              board version above merges the two halves by y instead, which is how it reaches O(n log n).
            </p>
          </div>
        </div>
      </section>

      {/* 4. T pairs */}
      <section id="heap" className={styles.section}>
        <div className="wrap">
          <div className={styles.sectionHead}>
            <h2>From one pair to T pairs</h2>
            <div>
              <p>
                The board algorithm remembers one number, t, the best distance so far. To return the T
                closest pairs, remember the best T distances in a max-heap of size T.
              </p>
              <p>
                The root of a max-heap is its largest value. Here that is the T-th best distance, which
                is the distance a new pair has to beat. So the root takes the place of t, and the slab is
                drawn with that thickness. With T = 1 the heap holds one number and it is exactly the
                professor&apos;s t.
              </p>
            </div>
          </div>
          <HeapLab />
          <p className={styles.afterNote}>
            Each offer costs O(log T). A rejected offer costs O(1), because it only looks at the root.
          </p>
        </div>
      </section>

      {/* 5. k‑d tree */}
      <section id="kdtree" className={styles.sectionRule}>
        <div className="wrap">
          <div className={styles.kdHead}>
            <h2>One song against the rest</h2>
            <div className={styles.kdIntro}>
              <p>
                Finding the songs nearest to one chosen song is a different question from finding the
                closest pairs in the whole library. It has its own data structure, the k‑d tree. The
                course does not cover it, so here it is from the start.
              </p>
              <ol className={styles.kdSteps}>
                <li>
                  <strong>Build.</strong> Pick the median point on the x coordinate. It becomes the root,
                  and a line through it splits the points into two halves. Split each half on y, then
                  each quarter on x again, and keep going. With K coordinates the tree cycles through
                  all K.
                </li>
                <li>
                  <strong>Search.</strong> Walk down the tree, always taking the side of the line the
                  query is on. Keep the T nearest points met so far in the same max-heap as before.
                </li>
                <li>
                  <strong>Prune.</strong> On the way back up, look at the other side of each line. If the
                  line is farther from the query than the T-th nearest point found, nothing beyond it can
                  be closer. Skip that whole side.
                </li>
              </ol>
            </div>
          </div>
          <KdTreeLab />
        </div>
      </section>

      {/* 6. Limits */}
      <section className={styles.limits}>
        <div className={`wrap ${styles.limitsGrid}`}>
          <h2>Where it stops helping</h2>
          <div>
            <p>
              The time bounds above are proved for T = 1. For larger T the slab is thicker, and the cost
              depends on how the T-th smallest distance compares with the spacing of the data. We measure
              that instead of claiming a bound.
            </p>
            <p>
              Both structures rely on being able to rule out whole regions. As K grows, distances between
              points bunch together and the slab excludes less. The k‑d tree visits more of its nodes for
              the same reason. Both drift toward brute force. This is the curse of dimensionality.
            </p>
            <p>
              <Link href="/benchmarks">See it measured in the benchmarks</Link>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
