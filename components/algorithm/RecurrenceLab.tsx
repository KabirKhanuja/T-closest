"use client";

import { useEffect, useRef, useState } from "react";

import styles from "./algo.module.css";

/**
 * Where T(n) = 2T(n/2) + O(n) comes from.
 * Left: what one call does and what each step costs.
 * Right: the levels of the recursion for a chosen n, added up.
 *
 * Costs are counted in simple steps with constants dropped (7n counts as n),
 * the same way the recurrence is written.
 */
type Mode = "merge" | "sort";

interface Row {
  kind: "level" | "gap";
  count: number;
  size: number;
  /** Total work of the whole level. */
  cost: number;
  /** log2 of the group size, used by the sort version. */
  logSize: number;
}

const fmt = (v: number) => Math.round(v).toLocaleString("en-US");

function buildRows(exp: number, mode: Mode): Row[] {
  const n = 2 ** exp;
  const level = (j: number): Row => {
    const logSize = exp - j;
    return { kind: "level", count: 2 ** j, size: n / 2 ** j, logSize, cost: mode === "merge" ? n : n * logSize };
  };
  if (exp <= 4) return Array.from({ length: exp }, (_, j) => level(j));
  return [level(0), level(1), level(2), { kind: "gap", count: 0, size: 0, cost: 0, logSize: 0 }, level(exp - 1)];
}

export default function RecurrenceLab() {
  const [mode, setMode] = useState<Mode>("merge");
  const [exp, setExp] = useState(3);
  const [shown, setShown] = useState(0);
  const [playing, setPlaying] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  const n = 2 ** exp;
  const rows = buildRows(exp, mode);
  const last = rows.length + 1; // every row, then the total
  const done = shown >= last;

  const brute = (n * (n - 1)) / 2;
  const mergeTotal = n * exp;
  const sortTotal = (n * exp * (exp + 1)) / 2;
  const total = mode === "merge" ? mergeTotal : sortTotal;
  const biggest = Math.max(brute, sortTotal);

  // Reveal one level at a time while playing.
  const ticking = playing && !done;
  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => setShown((s) => s + 1), 750);
    return () => clearInterval(id);
  }, [ticking]);

  // Start the first time the picture scrolls into view.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setPlaying(true);
          seen.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  const replay = () => { setShown(0); setPlaying(true); };
  const showAll = () => { setShown(99); setPlaying(false); };

  const steps: { what: string; cost: React.ReactNode; note: string; changes?: boolean }[] = [
    { what: "Solve the left half", cost: "T(n/2)", note: "the same algorithm on half the points" },
    { what: "Solve the right half", cost: "T(n/2)", note: "the same again" },
    { what: "Pick the points within t of the cut", cost: "n", note: "one look at each point" },
    mode === "merge"
      ? { what: "Put them in height order", cost: "n", note: "the two halves come back already ordered, so one merge is enough", changes: true }
      : { what: "Put them in height order", cost: "n log n", note: "sorting from scratch is log n rounds of merging, n work each", changes: true },
    { what: "Compare each with at most 7 above it", cost: "7n", note: "the fact proved in the section above" },
  ];

  return (
    <div className={styles.recLab}>
      <div className={styles.recLeft}>
        <span className="field-label" id="rec-mode">How the strip points get into height order</span>
        <div className="seg" role="group" aria-labelledby="rec-mode">
          <button type="button" aria-pressed={mode === "merge"} onClick={() => { setMode("merge"); showAll(); }}>Merge the two halves</button>
          <button type="button" aria-pressed={mode === "sort"} onClick={() => { setMode("sort"); showAll(); }}>Sort them again</button>
        </div>

        <table className={styles.recSteps}>
          <caption>What one call does, with n points</caption>
          <tbody>
            {steps.map((s) => (
              <tr key={s.what} className={s.changes ? styles.recChanged : undefined}>
                <th scope="row">
                  {s.what}
                  <small>{s.note}</small>
                </th>
                <td>{s.cost}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className={styles.recFormula} aria-live="polite">
          <p className={styles.recAdd}>Add the rows</p>
          <p key={mode} className={styles.recLine}>
            T(n) = 2T(n/2) + {mode === "merge" ? "O(n)" : "O(n log n)"}
          </p>
          <p key={`${mode}-r`} className={styles.recResult}>
            = O(n log{mode === "sort" ? <sup>2</sup> : null} n)
          </p>
          <p className={styles.recWhy}>
            {mode === "merge"
              ? "There are log n levels of halving, and every level does n work in total."
              : "There are log n levels of halving, and a level now does up to n log n work. That is one extra log n."}
          </p>
        </div>
      </div>

      <div className={styles.recRight}>
        <div className={styles.recTop}>
          <label className={styles.recSlider}>
            <span className="field-label">Number of points: <strong>{fmt(n)}</strong>, which halves {exp} times</span>
            <input type="range" min={3} max={14} step={1} value={exp} onChange={(e) => { setExp(Number(e.target.value)); showAll(); }} />
          </label>
          <button type="button" className="btn btn-quiet" onClick={replay}>{done ? "Replay" : "Restart"}</button>
        </div>

        <div className={styles.recLevels} ref={root}>
          <div className={styles.recHeadRow}>
            <span>Groups at each level of cutting</span>
            <span>Work on that level</span>
          </div>
          {rows.map((r, i) => {
            const on = i < shown;
            if (r.kind === "gap") {
              return (
                <div key="gap" className={`${styles.recRow} ${on ? styles.recOn : ""}`}>
                  <div className={styles.recGap}>{exp - 4} more levels like these</div>
                  <div className={styles.recCost}>⋮</div>
                </div>
              );
            }
            return (
              <div key={r.count} className={`${styles.recRow} ${on ? styles.recOn : ""}`}>
                <div className={styles.recBoxes}>
                  {r.count <= 8
                    ? Array.from({ length: r.count }, (_, b) => <span key={b} className={styles.recBox}>{fmt(r.size)}</span>)
                    : <span className={`${styles.recBox} ${styles.recMany}`}>{fmt(r.count)} groups of {fmt(r.size)}</span>}
                </div>
                <div className={styles.recCost}>
                  <small>
                    {fmt(r.count)} × {fmt(r.size)}{mode === "sort" ? ` × ${r.logSize}` : ""}
                  </small>
                  {fmt(r.cost)}
                </div>
              </div>
            );
          })}
          <div className={`${styles.recRow} ${styles.recTotal} ${shown > rows.length ? styles.recOn : ""}`}>
            <div>
              {mode === "merge"
                ? <>{exp} levels × {fmt(n)} = n log n</>
                : <>{fmt(n)} × ({Array.from({ length: exp <= 4 ? exp : 3 }, (_, j) => exp - j).join(" + ")}{exp > 4 ? " + … + 1" : ""}), about n log<sup>2</sup> n ÷ 2</>}
            </div>
            <div className={styles.recCost}>{fmt(total)}</div>
          </div>
        </div>

        <dl className={styles.recBars}>
          {([
            ["Check every pair", brute, "brute"],
            ["Divide and conquer, sorting again", sortTotal, "sort"],
            ["Divide and conquer, merging", mergeTotal, "merge"],
          ] as const).map(([label, value, key]) => (
            <div key={key} className={key === mode ? styles.recBarOn : undefined}>
              <dt>{label}</dt>
              <dd>
                <i className={key === "brute" ? styles.recBarBrute : undefined} style={{ width: `${Math.max(0.4, (value / biggest) * 100)}%` }} />
                <span>{fmt(value)}</span>
              </dd>
            </div>
          ))}
        </dl>
        <p className={styles.recNote}>
          {brute >= 2 * total
            ? <>For {fmt(n)} points, checking every pair is about {fmt(brute / total)} times the work.</>
            : <>For only {fmt(n)} points there is almost nothing to save yet. Move the slider and watch the gap open.</>}
          {" "}These are step counts with constants dropped, so read them as growth, not as exact timings.
        </p>
      </div>
    </div>
  );
}
