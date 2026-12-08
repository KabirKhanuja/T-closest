"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import styles from "./Benchmarks.module.css";
import { formatInt, formatMs, formatPercent, formatThousands, formatTimes } from "./format";
import LineChart from "./LineChart";
import {
  DIMENSION_N,
  DIMENSIONS,
  SIZES,
  TREE_N,
  TREE_QUERIES,
  type PairsRow,
  type TreeRow,
  type WorkerMessage,
} from "./types";

const K_CHOICES = [2, 3, 4, 6];
const T_CHOICES = [1, 10, 100];

const INK = "var(--ink)";
const GREY = "#8e8e93";

type Status =
  | { phase: "running"; index: number; total: number; label: string }
  | { phase: "done"; totalMs: number }
  | { phase: "failed"; message: string };

interface Results {
  sizes: PairsRow[];
  dimensions: PairsRow[];
  tree: TreeRow[];
}

const EMPTY: Results = { sizes: [], dimensions: [], tree: [] };

function speedPhrase(row: PairsRow): string {
  const ratio = row.bruteMs / row.dcMs;
  if (ratio >= 1.05) return `ran ${formatTimes(ratio)} times faster than checking every pair`;
  if (ratio <= 0.95) return `ran ${formatTimes(1 / ratio)} times slower than checking every pair`;
  return "took about as long as checking every pair";
}

/** Axis tick text for millisecond values: 0, 0.1, 1, 100, 1,000. */
function msTick(ms: number): string {
  return Number(ms.toPrecision(3)).toLocaleString("en-US");
}

/** Bytes in plain units: 512 bytes, 64 KB, 1.2 MB. */
function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${Math.round(bytes)} bytes`;
  if (bytes < 1024 * 1024) return `${formatInt(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Large counts in words: 60 thousand, 128 million, 1.2 billion. */
function formatCount(value: number): string {
  if (value >= 1e9) return `${(value / 1e9).toFixed(1)} billion`;
  if (value >= 1e6) return `${formatInt(value / 1e6)} million`;
  if (value >= 1e4) return `${formatInt(value / 1e3)} thousand`;
  return formatInt(value);
}

const noSubscription = () => () => {};

function share(row: PairsRow): number {
  return row.dcDistances / row.bruteDistances;
}

function Segmented<V extends number | string>({
  label,
  options,
  value,
  onChange,
  format = String,
}: {
  label: string;
  options: readonly V[];
  value: V;
  onChange: (value: V) => void;
  format?: (value: V) => string;
}) {
  return (
    <div className={styles.control}>
      <span className="field-label">{label}</span>
      <div className="seg" role="group" aria-label={label}>
        {options.map((option) => (
          <button key={String(option)} type="button" aria-pressed={option === value} onClick={() => onChange(option)}>
            {format(option)}
          </button>
        ))}
      </div>
    </div>
  );
}

function ScaleToggle({ log, onChange }: { log: boolean; onChange: (log: boolean) => void }) {
  return (
    <div className="seg" role="group" aria-label="Vertical scale">
      <button type="button" aria-pressed={!log} onClick={() => onChange(false)}>Linear</button>
      <button type="button" aria-pressed={log} onClick={() => onChange(true)}>Log</button>
    </div>
  );
}

function PairsTable({ rows, by, waiting }: { rows: PairsRow[]; by: "n" | "K"; waiting: string }) {
  return (
    <div className="table-scroll">
      <table className="data">
        <thead>
          <tr>
            <th scope="col">{by}</th>
            <th scope="col">Every pair, ms</th>
            <th scope="col">Divide and conquer, ms</th>
            <th scope="col">Times faster</th>
            <th scope="col">Pairs measured, every pair</th>
            <th scope="col">Pairs measured, divide and conquer</th>
            <th scope="col">Share measured</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={7} className={styles.waiting}>{waiting}</td>
            </tr>
          )}
          {rows.map((row) => (
            <tr key={by === "n" ? row.n : row.K}>
              <td>{by === "n" ? formatInt(row.n) : row.K}</td>
              <td>{formatMs(row.bruteMs)}</td>
              <td>{formatMs(row.dcMs)}</td>
              <td>{formatTimes(row.bruteMs / row.dcMs)}×</td>
              <td>{formatInt(row.bruteDistances)}</td>
              <td>{formatInt(row.dcDistances)}</td>
              <td>{formatPercent(share(row))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Benchmarks() {
  const [K, setK] = useState(2);
  const [T, setT] = useState(10);
  const [ran, setRan] = useState({ K: 2, T: 10 });
  const [results, setResults] = useState<Results>(EMPTY);
  const [status, setStatus] = useState<Status>({ phase: "running", index: 0, total: 23, label: "Starting" });
  const [logSizes, setLogSizes] = useState(false);
  const [logDimensions, setLogDimensions] = useState(true);

  const worker = useRef<Worker | null>(null);
  const runId = useRef(0);

  /** Start a run. Any run in progress is abandoned. */
  const launch = useCallback((k: number, t: number) => {
    worker.current?.terminate();
    const id = ++runId.current;
    let w: Worker;
    try {
      w = new Worker(new URL("./bench.worker.ts", import.meta.url));
    } catch {
      setStatus({ phase: "failed", message: "This browser could not start a background worker." });
      return;
    }
    worker.current = w;

    w.onmessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data;
      if (message.runId !== runId.current) return;
      switch (message.type) {
        case "step":
          setStatus({ phase: "running", index: message.index, total: message.total, label: message.label });
          break;
        case "sizes":
          setResults((r) => ({ ...r, sizes: [...r.sizes, message.row].sort((a, b) => a.n - b.n) }));
          break;
        case "dimensions":
          setResults((r) => ({ ...r, dimensions: [...r.dimensions, message.row] }));
          break;
        case "tree":
          setResults((r) => ({ ...r, tree: [...r.tree, message.row] }));
          break;
        case "done":
          setStatus({ phase: "done", totalMs: message.totalMs });
          break;
        case "failed":
          setStatus({ phase: "failed", message: message.message });
          break;
      }
    };
    w.onerror = () => {
      if (id === runId.current) {
        setStatus({ phase: "failed", message: "The benchmark worker stopped unexpectedly. Reload the page to try again." });
      }
    };
    w.postMessage({ runId: id, K: k, T: t });
  }, []);

  // A first run starts as soon as the page opens.
  useEffect(() => {
    const timer = setTimeout(() => launch(2, 10), 0);
    return () => {
      clearTimeout(timer);
      worker.current?.terminate();
      worker.current = null;
    };
  }, [launch]);

  function rerun() {
    setResults(EMPTY);
    setRan({ K, T });
    setStatus({ phase: "running", index: 0, total: 23, label: "Starting" });
    launch(K, T);
  }

  const { sizes, dimensions, tree } = results;
  const running = status.phase === "running";
  const changed = K !== ran.K || T !== ran.T;

  const comparisons = sizes.length + dimensions.length;
  const pairsAgree = [...sizes, ...dimensions].every((row) => row.match);
  const treeAgree = tree.every((row) => row.match);
  const treeQueries = tree.reduce((sum, row) => sum + row.queries, 0);

  /* ---- takeaways, written from the measured numbers ---- */

  let sizesTakeaway = "The first measurements will appear here in a moment.";
  if (sizes.length > 0) {
    const last = sizes[sizes.length - 1];
    sizesTakeaway =
      `With ${formatInt(last.n)} points, checking every pair took ${formatMs(last.bruteMs)} ms. ` +
      `Divide and conquer took ${formatMs(last.dcMs)} ms. It ${speedPhrase(last)}, because it measured only ` +
      `${formatInt(last.dcDistances)} of the ${formatInt(last.bruteDistances)} possible pairs.`;
  }

  let dimensionsTakeaway = "Waiting for the first dimension to be measured.";
  if (dimensions.length === 1) {
    const first = dimensions[0];
    dimensionsTakeaway = `With ${first.K} features, divide and conquer measured ${formatPercent(share(first))} of all pairs and ${speedPhrase(first)}.`;
  } else if (dimensions.length > 1) {
    const first = dimensions[0];
    const last = dimensions[dimensions.length - 1];
    dimensionsTakeaway =
      `With ${first.K} features, divide and conquer measured only ${formatPercent(share(first))} of all pairs and ${speedPhrase(first)}. ` +
      `With ${last.K} features it had to measure ${formatPercent(share(last))} and ${speedPhrase(last)}.`;
  }

  let treeTakeaway = "Waiting for the first tree to be built.";
  if (tree.length > 0) {
    const first = tree[0];
    const last = tree[tree.length - 1];
    treeTakeaway =
      `With ${first.K} features, one search looked at about ${formatInt(first.meanVisited)} of ${formatInt(first.n)} points.` +
      (tree.length > 1
        ? ` With ${last.K} features it looked at ${formatInt(last.meanVisited)}, which is ${formatPercent(last.meanVisited / last.n)} of them.`
        : "");
  }

  // Processor cores this device reports. Zero on the server and in browsers that hide it.
  const cores = useSyncExternalStore(noSubscription, () => navigator.hardwareConcurrency || 0, () => 0);

  const biggest = sizes.length > 0 ? sizes[sizes.length - 1] : null;
  const fewest = dimensions.length > 0 ? dimensions[0] : null;
  const most = dimensions.length > 1 ? dimensions[dimensions.length - 1] : null;

  return (
    <>
      {/* ---------- opening and controls ---------- */}
      <section className={styles.intro}>
        <div className={`wrap ${styles.introGrid}`}>
          <h1 className={styles.heading}>Measured on this device</h1>
          <div className={styles.introSide}>
            <p className={styles.lede}>
              This page races two ways of finding the closest pairs, live, in your browser. One checks every
              pair. The other is divide and conquer. Both always give the same answer, so the only question is
              how long each one takes.
            </p>

            <div className={styles.controls}>
              <Segmented label="K, for the first chart" options={K_CHOICES} value={K} onChange={setK} />
              <Segmented label="T, closest pairs wanted" options={T_CHOICES} value={T} onChange={setT} />
              <button type="button" className={`btn btn-primary ${styles.run}`} onClick={rerun}>
                {running ? "Restart" : "Run again"}
              </button>
            </div>

            <div className={styles.status} aria-live="polite">
              <div
                className={styles.progress}
                role="progressbar"
                aria-label="Benchmark progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={status.phase === "running" ? Math.round((status.index / status.total) * 100) : 100}
              >
                <i style={{ width: status.phase === "running" ? `${(status.index / status.total) * 100}%` : "100%" }} />
              </div>
              {status.phase === "running" && (
                <p>
                  Measuring step {status.index + 1} of {status.total}. {status.label}.
                </p>
              )}
              {status.phase === "done" && (
                <p>
                  Finished in {(status.totalMs / 1000).toFixed(1)} s with K = {ran.K} and T = {ran.T}.
                  {changed && ` Press Run again to measure K = ${K}, T = ${T}.`}
                </p>
              )}
              {status.phase === "failed" && <p className={styles.bad}>{status.message}</p>}

              {comparisons + tree.length > 0 && (
                <p className={pairsAgree && treeAgree ? styles.good : styles.bad}>
                  {pairsAgree && treeAgree
                    ? `Check passed. Divide and conquer returned the same ${ran.T === 1 ? "distance" : `${ran.T} distances`} as brute force in all ${comparisons} comparisons` +
                      (treeQueries > 0 ? `, and all ${formatInt(treeQueries)} k‑d tree queries matched a linear scan.` : ".")
                    : "Check failed. The methods disagreed on at least one run, so these timings should not be trusted."}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- the short version ---------- */}
      <section className={styles.short}>
        <div className={`wrap ${styles.shortGrid}`}>
          <p className={styles.shortHeadline}>
            {biggest ? (
              <>
                <em>{formatTimes(biggest.bruteMs / biggest.dcMs)} times faster</em> than checking every pair.
              </>
            ) : (
              "Racing the two methods now."
            )}
          </p>
          <dl className={styles.shortList}>
            <div>
              <dt>The race</dt>
              <dd>
                Find the {ran.T === 1 ? "closest pair" : `${ran.T} closest pairs`} among{" "}
                {biggest ? formatInt(biggest.n) : "thousands of"} random points, each with {ran.K} coordinates.
              </dd>
            </div>
            <div>
              <dt>Why it wins</dt>
              <dd>
                It skips pairs that cannot be the closest.
                {biggest &&
                  ` Out of ${formatInt(biggest.bruteDistances)} possible pairs, it measured ${formatInt(biggest.dcDistances)}.`}
              </dd>
            </div>
            <div>
              <dt>The catch</dt>
              <dd>
                Every extra feature makes skipping harder.
                {fewest && most &&
                  ` With ${fewest.K} features it is ${formatTimes(fewest.bruteMs / fewest.dcMs)} times faster. With ${most.K} it is ${formatTimes(most.bruteMs / most.dcMs)} times.`}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* ---------- A: time against n ---------- */}
      <section className={styles.sizes}>
        <div className="wrap">
          <div className={styles.sizesGrid}>
            <figure className={styles.figure}>
              <LineChart
                series={[
                  { name: "Brute force", color: GREY, points: sizes.map((r) => ({ x: r.n, y: r.bruteMs })) },
                  { name: "Divide and conquer", color: INK, points: sizes.map((r) => ({ x: r.n, y: r.dcMs })) },
                ]}
                xTicks={SIZES}
                xFromZero
                xLabel="n, number of points"
                yLabel="milliseconds"
                xFormat={formatThousands}
                yFormat={msTick}
                log={logSizes}
                emptyText="Measuring the first sizes"
                description={`Line chart of running time against n for brute force and divide and conquer at K = ${ran.K}, T = ${ran.T}.`}
              />
            </figure>

            <div className={styles.sizesText}>
              <h2>More points, bigger gap</h2>
              <p className={styles.setup}>
                The {ran.T === 1 ? "closest pair" : `${ran.T} closest pairs`} among n points in {ran.K} dimensions.
                Checking every pair gets four times slower each time the number of points doubles. Divide and
                conquer barely notices.
              </p>
              <p className={styles.takeaway}>{sizesTakeaway}</p>
              <div className={styles.scale}>
                <ScaleToggle log={logSizes} onChange={setLogSizes} />
                <span>{logSizes ? "Each gridline is ten times the one below it." : "Switch to a log scale to read the lower line."}</span>
              </div>
            </div>
          </div>

          <details className={styles.exact}>
            <summary>See the exact numbers</summary>
            <PairsTable rows={sizes} by="n" waiting="Measuring. Rows appear as each size finishes." />
          </details>
        </div>
      </section>

      {/* ---------- B: the curse of dimensionality ---------- */}
      <section className={styles.dimensions}>
        <div className="wrap">
          <div className={styles.dimensionsHead}>
            <h2>More features, less to skip</h2>
            <div>
              <p>
                Now the number of points stays at {formatInt(DIMENSION_N)} and the number of features, K, grows
                from 2 to 10. With more features, points stop having clear near and far neighbours, so fewer
                pairs can be skipped.
              </p>
              <p className={styles.takeaway}>{dimensionsTakeaway}</p>
            </div>
          </div>

          <div className={styles.scaleRow}>
            <ScaleToggle log={logDimensions} onChange={setLogDimensions} />
          </div>

          <div className={styles.pairOfCharts}>
            <figure className={styles.figure}>
              <figcaption>Running time</figcaption>
              <LineChart
                series={[
                  { name: "Brute force", color: GREY, points: dimensions.map((r) => ({ x: r.K, y: r.bruteMs })) },
                  { name: "Divide and conquer", color: INK, points: dimensions.map((r) => ({ x: r.K, y: r.dcMs })) },
                ]}
                xTicks={DIMENSIONS}
                xLabel="K, number of dimensions"
                yLabel="milliseconds"
                yFormat={msTick}
                log={logDimensions}
                emptyText="Runs after the k‑d tree measurements"
                description={`Line chart of running time against K for brute force and divide and conquer at n = ${DIMENSION_N}.`}
              />
            </figure>
            <figure className={styles.figure}>
              <figcaption>Distances computed, as a share of all n(n − 1)/2 pairs</figcaption>
              <LineChart
                series={[
                  { name: "Brute force", color: GREY, reference: true, points: dimensions.length ? [{ x: 2, y: 100 }, { x: 10, y: 100 }] : [] },
                  { name: "Divide and conquer", color: INK, points: dimensions.map((r) => ({ x: r.K, y: share(r) * 100 })) },
                ]}
                xTicks={DIMENSIONS}
                xLabel="K, number of dimensions"
                yLabel="percent of all pairs"
                yFormat={(y) => `${Number(y.toPrecision(3))}%`}
                log={logDimensions}
                emptyText="Runs after the k‑d tree measurements"
                description="Line chart of the share of all pairs whose distance divide and conquer computed, against K. Brute force is a flat line at 100 percent."
              />
            </figure>
          </div>

          <details className={styles.exact}>
            <summary>See the exact numbers</summary>
            <PairsTable rows={dimensions} by="K" waiting="Measuring. Rows appear as each dimension finishes." />
          </details>
        </div>
      </section>

      {/* ---------- C: the k‑d tree ---------- */}
      <section className={styles.tree}>
        <div className={`wrap ${styles.treeGrid}`}>
          <div className={styles.treeText}>
            <h2>Searching for one song slows down too</h2>
            <p>
              This is the k‑d tree, the structure behind the song search. It looks for the{" "}
              {ran.T === 1 ? "nearest point" : `${ran.T} nearest points`} to one chosen point among{" "}
              {formatInt(TREE_N)}. A plain scan looks at every point. The tree looks at far fewer, until there
              are too many features. Each value is the average of {TREE_QUERIES} searches.
            </p>
            <p className={styles.takeaway}>{treeTakeaway}</p>

          </div>

          <div className={styles.treeData}>
            <figure className={styles.figure}>
              <LineChart
                series={[
                  { name: "Linear scan", color: GREY, reference: true, points: tree.length ? [{ x: 2, y: 100 }, { x: 10, y: 100 }] : [] },
                  { name: "k‑d tree", color: INK, points: tree.map((r) => ({ x: r.K, y: (r.meanVisited / r.n) * 100 })) },
                ]}
                xTicks={DIMENSIONS}
                xLabel="K, number of dimensions"
                yLabel="percent of points visited per query"
                yFormat={(y) => `${Number(y.toPrecision(3))}%`}
                emptyText="Building the first tree"
                description={`Line chart of the share of points a k‑d tree query visits against K, at n = ${TREE_N}. A linear scan is a flat line at 100 percent.`}
              />
            </figure>
            <details className={`${styles.exact} ${styles.exactTight}`}>
              <summary>See the exact numbers</summary>
            <div className="table-scroll">
              <table className="data">
                <thead>
                  <tr>
                    <th scope="col">K</th>
                    <th scope="col">Points visited</th>
                    <th scope="col">Share of tree</th>
                    <th scope="col">Build, ms</th>
                  </tr>
                </thead>
                <tbody>
                  {tree.length === 0 && (
                    <tr>
                      <td colSpan={4} className={styles.waiting}>Measuring.</td>
                    </tr>
                  )}
                  {tree.map((row) => (
                    <tr key={row.K}>
                      <td>{row.K}</td>
                      <td>{formatInt(row.meanVisited)}</td>
                      <td>{formatPercent(row.meanVisited / row.n)}</td>
                      <td>{formatMs(row.buildMs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </details>
          </div>
        </div>
      </section>

      {/* ---------- D: how much compute it takes ---------- */}
      <section className={styles.compute}>
        <div className="wrap">
          <div className={styles.computeHead}>
            <h2>How much compute it takes</h2>
            <p>
              {biggest
                ? `The cost of the biggest race above: the ${ran.T === 1 ? "closest pair" : `${ran.T} closest pairs`} among ${formatInt(biggest.n)} points with ${ran.K} coordinates each. Both methods ran on one processor core${cores > 0 ? ` of the ${cores} this device reports` : ""}, with no graphics card and no server.`
                : "The cost of the biggest race will appear here when it finishes."}
            </p>
          </div>

          <div className="table-scroll">
            <table className={`data ${styles.computeTable}`}>
              <thead>
                <tr>
                  <th scope="col">What it costs</th>
                  <th scope="col">Checking every pair</th>
                  <th scope="col">Divide and conquer</th>
                </tr>
              </thead>
              <tbody>
                {!biggest && (
                  <tr>
                    <td colSpan={3} className={styles.waiting}>Measuring.</td>
                  </tr>
                )}
                {biggest && (
                  <>
                    <tr>
                      <th scope="row">
                        Processor time
                        <small>measured, on one core</small>
                      </th>
                      <td>{formatMs(biggest.bruteMs)} ms</td>
                      <td>{formatMs(biggest.dcMs)} ms</td>
                    </tr>
                    <tr>
                      <th scope="row">
                        Distances worked out
                        <small>counted exactly</small>
                      </th>
                      <td>{formatInt(biggest.bruteDistances)}</td>
                      <td>{formatInt(biggest.dcDistances)}</td>
                    </tr>
                    <tr>
                      <th scope="row">
                        Arithmetic steps
                        <small>each distance is {biggest.K} subtractions, {biggest.K} multiplications and {biggest.K} additions</small>
                      </th>
                      <td>{formatCount(biggest.bruteDistances * biggest.K * 3)}</td>
                      <td>{formatCount(biggest.dcDistances * biggest.K * 3)}</td>
                    </tr>
                    <tr>
                      <th scope="row">
                        Memory for the points
                        <small>{formatInt(biggest.n)} points × {biggest.K} numbers × 8 bytes</small>
                      </th>
                      <td>{formatBytes(biggest.n * biggest.K * 8)}</td>
                      <td>{formatBytes(biggest.n * biggest.K * 8)}</td>
                    </tr>
                    <tr>
                      <th scope="row">
                        Extra working memory
                        <small>estimated from the data structures: the heap of {ran.T}, plus a sorted index for divide and conquer</small>
                      </th>
                      <td>{formatBytes(ran.T * 24)}</td>
                      <td>{formatBytes(ran.T * 24 + biggest.n * 4)}</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>

          <p className={styles.computeNote}>
            {biggest &&
              `Divide and conquer spends about ${formatBytes(biggest.n * 4)} more memory and skips ${(Math.floor((1 - biggest.dcDistances / biggest.bruteDistances) * 10000) / 100).toFixed(2)}% of the arithmetic. `}
            {status.phase === "done" &&
              `Everything on this page, all ${comparisons} races and ${formatInt(treeQueries)} tree searches, took ${(status.totalMs / 1000).toFixed(1)} seconds of processor time in total.`}
          </p>
        </div>
      </section>
    </>
  );
}
