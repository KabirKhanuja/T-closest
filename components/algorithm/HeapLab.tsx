"use client";

import { useState } from "react";

import styles from "./algo.module.css";

/**
 * A small max-heap of capacity T that the visitor can feed by hand.
 * The logic mirrors BoundedHeap in lib/algo/heap.ts, written on a plain array
 * so that every intermediate layout can be drawn.
 */
interface Offer {
  value: number;
  kept: boolean;
  /** Value pushed out of a full heap, if any. */
  evicted: number | null;
  /** The bound the value was tested against. Infinity while the heap is not full. */
  bound: number;
}

interface HeapState {
  heap: number[];
  log: Offer[];
  /** Position of the value added by the latest offer, or -1. */
  fresh: number;
}

function offer(state: HeapState, T: number, value: number): HeapState {
  const heap = state.heap.slice();
  const bound = heap.length < T ? Infinity : heap[0];
  let kept = false;
  let evicted: number | null = null;
  let i = -1;

  if (heap.length < T) {
    heap.push(value);
    i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent] >= heap[i]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
    kept = true;
  } else if (value < heap[0]) {
    evicted = heap[0];
    heap[0] = value;
    i = 0;
    for (;;) {
      const l = 2 * i + 1, r = l + 1;
      let largest = i;
      if (l < heap.length && heap[l] > heap[largest]) largest = l;
      if (r < heap.length && heap[r] > heap[largest]) largest = r;
      if (largest === i) break;
      [heap[largest], heap[i]] = [heap[i], heap[largest]];
      i = largest;
    }
    kept = true;
  }

  return { heap, log: [{ value, kept, evicted, bound }, ...state.log].slice(0, 6), fresh: kept ? i : -1 };
}

function run(T: number, values: number[]): HeapState {
  let state: HeapState = { heap: [], log: [], fresh: -1 };
  for (const v of values) state = offer(state, T, v);
  return { ...state, fresh: -1 };
}

const SEED_VALUES = [0.42, 0.17, 0.63, 0.29, 0.51, 0.08];
const T_OPTIONS = [1, 2, 3, 4, 5, 6, 7];

// Tree drawing
const VIEW_W = 520;
const LEVEL_H = 76;
const R = 23;

function nodeXY(i: number): [number, number] {
  const level = Math.floor(Math.log2(i + 1));
  const first = (1 << level) - 1;
  const slots = 1 << level;
  return [((i - first + 0.5) / slots) * VIEW_W, 34 + level * LEVEL_H];
}

function describe(o: Offer): string {
  const v = o.value.toFixed(2);
  if (!o.kept) return `${v} rejected. It does not beat the bound ${o.bound.toFixed(2)}.`;
  if (o.evicted === null) return `${v} kept. The heap was not full yet.`;
  return `${v} kept. It replaced ${o.evicted.toFixed(2)}, the largest value held.`;
}

export default function HeapLab() {
  const [T, setT] = useState(5);
  const [state, setState] = useState<HeapState>(() => run(5, SEED_VALUES));
  const [typed, setTyped] = useState("");

  const { heap, log, fresh } = state;
  const full = heap.length === T;
  const levels = Math.floor(Math.log2(T)) + 1;
  const viewH = 34 + (levels - 1) * LEVEL_H + 40;
  const typedValue = Number(typed);
  const typedOk = typed.trim() !== "" && Number.isFinite(typedValue) && typedValue >= 0 && typedValue <= 10;

  const give = (value: number) => setState((s) => offer(s, T, value));

  return (
    <div className={styles.heapLab}>
      <div className={styles.heapControls}>
        <div>
          <span className="field-label" id="heap-t-label">T, the number of pairs to keep</span>
          <div className={`seg ${styles.heapSeg}`} role="group" aria-labelledby="heap-t-label">
            {T_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={option === T}
                onClick={() => {
                  setT(option);
                  setState({ heap: [], log: [], fresh: -1 });
                }}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.heapButtons}>
          <button type="button" className="btn btn-primary" onClick={() => give(Math.round(Math.random() * 100) / 100)}>
            Offer a random distance
          </button>
          <form
            className={styles.heapForm}
            onSubmit={(e) => {
              e.preventDefault();
              if (!typedOk) return;
              give(Math.round(typedValue * 100) / 100);
              setTyped("");
            }}
          >
            <label className="sr-only" htmlFor="heap-typed">A distance between 0 and 10</label>
            <input
              id="heap-typed"
              className={styles.heapInput}
              type="number"
              inputMode="decimal"
              min={0}
              max={10}
              step={0.01}
              placeholder="0.35"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
            <button type="submit" className="btn btn-quiet" disabled={!typedOk}>Offer</button>
          </form>
          <button type="button" className="btn btn-quiet" onClick={() => setState({ heap: [], log: [], fresh: -1 })}>
            Empty the heap
          </button>
        </div>

        <p className={styles.heapBound} aria-live="polite">
          <span className="muted">Bound, the value that replaces t</span>
          <strong className="nums">{full ? heap[0].toFixed(2) : "∞"}</strong>
          <span className="muted">
            {full
              ? "The heap is full. A new pair is kept only if its distance is smaller than this."
              : `The heap holds ${heap.length} of ${T}. Every pair is kept until it is full.`}
          </span>
        </p>
      </div>

      <div className={styles.heapView}>
        <svg className={styles.heapSvg} viewBox={`0 0 ${VIEW_W} ${viewH}`} role="img" aria-label={`Max-heap holding ${heap.length} of ${T} distances. ${full ? `The root is ${heap[0].toFixed(2)}.` : ""}`}>
          {Array.from({ length: T }, (_, i) => {
            if (i === 0) return null;
            const [x, y] = nodeXY(i);
            const [px, py] = nodeXY((i - 1) >> 1);
            return <line key={`e${i}`} x1={px} y1={py} x2={x} y2={y} stroke={i < heap.length ? "#1d1d1f" : "#d2d2d7"} strokeWidth={1} strokeDasharray={i < heap.length ? undefined : "3 4"} />;
          })}
          {Array.from({ length: T }, (_, i) => {
            const [x, y] = nodeXY(i);
            const filled = i < heap.length;
            const isRoot = i === 0 && filled;
            return (
              <g key={`n${i}`}>
                <circle
                  cx={x}
                  cy={y}
                  r={R}
                  fill={isRoot ? "#d9480f" : "#ffffff"}
                  stroke={filled ? (isRoot ? "#d9480f" : i === fresh ? "#0066cc" : "#1d1d1f") : "#d2d2d7"}
                  strokeWidth={i === fresh && filled ? 2.5 : 1.25}
                  strokeDasharray={filled ? undefined : "3 4"}
                />
                {filled && (
                  <text x={x} y={y + 5} textAnchor="middle" className={styles.heapNodeText} fill={isRoot ? "#ffffff" : "#1d1d1f"}>
                    {heap[i].toFixed(2)}
                  </text>
                )}
              </g>
            );
          })}
          {heap.length > 0 && (
            <text x={nodeXY(0)[0] + R + 10} y={nodeXY(0)[1] + 4} className={styles.heapNote}>
              root = largest kept
            </text>
          )}
        </svg>

        <div className={styles.heapArrayWrap}>
          <p className="field-label">The same heap as an array. The children of position i are 2i + 1 and 2i + 2.</p>
          <ol className={styles.heapArray}>
            {Array.from({ length: T }, (_, i) => (
              <li key={i} className={i < heap.length ? (i === 0 ? styles.heapCellRoot : styles.heapCell) : styles.heapCellEmpty}>
                <span className="nums">{i < heap.length ? heap[i].toFixed(2) : ""}</span>
                <small>{i}</small>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className={styles.heapLog}>
        <p className="field-label">Latest offers</p>
        {log.length === 0 ? (
          <p className="muted">Nothing offered yet.</p>
        ) : (
          <ol aria-live="polite">
            {log.map((o, i) => (
              <li key={`${log.length}-${i}`} className={o.kept ? styles.logKept : styles.logRejected}>
                {describe(o)}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
