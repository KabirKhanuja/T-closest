import type { PairsResponse } from "@/lib/types";

import { count, milliseconds, times } from "./format";
import styles from "./Proof.module.css";

/** Divide and conquer against brute force, for the run that is on screen. */
export default function Proof({ data, headingId }: { data: PairsResponse; headingId: string }) {
  const dc = data.stats.divideAndConquer;
  const brute = data.stats.bruteForce;
  const share = brute ? dc.distanceComputations / brute.distanceComputations : dc.distanceComputations / data.totalPairs;
  const sharePercent = share * 100;
  const shareText = sharePercent < 0.01 ? "under 0.01%" : `${sharePercent.toFixed(sharePercent < 1 ? 2 : 1)}%`;

  return (
    <div className={styles.grid}>
      <div className={styles.text}>
        <h2 id={headingId}>Same answer, a fraction of the work.</h2>
        <p>
          Brute force measures the distance between every two songs. For n = {count(data.n)} that is{" "}
          <span className="math">n(n−1)/2</span> = {count(data.totalPairs)} distances.
        </p>
        <p>
          Divide and conquer splits the songs at a median, solves each half, and then measures only the pairs
          that fall inside a thin slab around the cut. A max-heap of size T holds the best pairs so far, and
          its largest distance sets how thick the slab is.
        </p>
        {data.stats.resultsMatch === true && (
          <p className={styles.verdict}>
            Checked on this run: both methods returned the same {data.pairs.length} distances.
          </p>
        )}
        {data.stats.resultsMatch === false && (
          <p className={styles.verdictBad}>The two methods disagreed on this run. That is a bug.</p>
        )}
      </div>

      <div className={styles.figure}>
        <p className={styles.figureTitle}>Distances measured, drawn to the same scale</p>

        <div className={styles.bar}>
          <div className={styles.barHead}>
            <span>Brute force</span>
            <span className="mono nums">{count(brute ? brute.distanceComputations : data.totalPairs)}</span>
          </div>
          <div className={styles.track}>
            <span className={styles.fillBrute} style={{ width: "100%" }} />
          </div>
        </div>

        <div className={styles.bar}>
          <div className={styles.barHead}>
            <span>Divide and conquer</span>
            <span className="mono nums">{count(dc.distanceComputations)}</span>
          </div>
          <div className={styles.track}>
            <span className={styles.fillDc} style={{ width: `${Math.min(100, sharePercent)}%` }} />
          </div>
        </div>

        <p className={styles.caption}>
          The second bar is {shareText} of the first. It is drawn at least one pixel wide so it can be seen.
        </p>

        <dl className={styles.facts}>
          <div>
            <dt>Fewer distances</dt>
            <dd className="nums">{times(1 / share)}</dd>
          </div>
          <div>
            <dt>Divide and conquer took</dt>
            <dd className="nums">{milliseconds(dc.ms)}</dd>
          </div>
          {brute && (
            <div>
              <dt>Brute force took</dt>
              <dd className="nums">{milliseconds(brute.ms)}</dd>
            </div>
          )}
        </dl>
        <p className={styles.caption}>
          Times are from the server for this run. A repeated run reuses the stored brute force time.
        </p>
      </div>
    </div>
  );
}
