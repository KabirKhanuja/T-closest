import styles from "./Analysis.module.css";

/** The complexity summary. Static text, rendered on the server. */
export default function Analysis() {
  return (
    <section className={styles.analysis}>
      <div className="wrap">
        <h2>What the theory says</h2>

        <div className={`table-scroll ${styles.tableWrap}`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Method</th>
                <th scope="col">Question it answers</th>
                <th scope="col">Time</th>
                <th scope="col">Extra space</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Brute force</th>
                <td>T closest pairs</td>
                <td><span className="math">Θ(n² K)</span></td>
                <td><span className="math">O(T)</span></td>
              </tr>
              <tr>
                <th scope="row">Divide and conquer, in the plane</th>
                <td>Closest pair, K = 2</td>
                <td><span className="math">O(n log n)</span></td>
                <td><span className="math">O(n)</span></td>
              </tr>
              <tr>
                <th scope="row">Divide and conquer, K dimensions</th>
                <td>T closest pairs</td>
                <td>
                  <span className="math">O(n log<sup>K</sup> n)</span> for T = 1 as built here.{" "}
                  <span className="math">O(n log n)</span> is achievable for fixed K.
                </td>
                <td><span className="math">O(n + T)</span></td>
              </tr>
              <tr>
                <th scope="row">k‑d tree</th>
                <td>T nearest neighbours of one query</td>
                <td>
                  Build <span className="math">O(n log² n)</span> here. A query is about{" "}
                  <span className="math">O(log n)</span> at low K and up to <span className="math">O(n)</span> at
                  high K.
                </td>
                <td><span className="math">O(n)</span></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className={styles.notes}>
          <div className={styles.limits}>
            <h3>What the bounds leave out</h3>
            <p>
              The recurrence for K dimensions is{" "}
              <span className="math">T(n, K) ≤ 2 T(n/2, K) + T(n, K − 1)</span>: two halves, plus the slab, which
              is the same problem with one coordinate fewer. With a sorted sweep on the last coordinate this
              gives <span className="math">O(n log<sup>K</sup> n)</span>. Bentley and Shamos showed that a
              carefully chosen cut keeps the slab sparse and brings it down to{" "}
              <span className="math">O(n log n)</span> for any fixed K.
            </p>
            <p>
              Those guarantees are for T = 1. For larger T the slab is as thick as the T-th smallest distance
              found so far, so it holds more points. How many depends on the data, which is why this page
              measures it.
            </p>
            <p>
              As K grows, a point can be far from a cut on one coordinate and still be the nearest neighbour
              overall, so fewer candidates are ruled out. Divide and conquer drifts toward brute force and the
              k‑d tree visits most of its nodes. This is the curse of dimensionality.
            </p>
          </div>

          <div>
            <h3>Sources</h3>
            <ul className={styles.sources}>
              <li>Cormen, Leiserson, Rivest, Stein. Introduction to Algorithms, 3rd ed., section 33.4.</li>
              <li>Kleinberg, Tardos. Algorithm Design, section 5.4.</li>
              <li>Bentley, Shamos. Divide-and-conquer in multidimensional space. STOC 1976.</li>
              <li>Bentley. Multidimensional binary search trees used for associative searching. CACM 1975.</li>
              <li>Spotify Tracks Dataset, 114,000 tracks with audio features, used for the song library.</li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
