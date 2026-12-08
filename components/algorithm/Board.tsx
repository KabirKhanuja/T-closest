"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { recordClosestPair, type Point2, type Step } from "@/lib/algo/closestPair2d";

import styles from "./algo.module.css";
import { scatter, seeded } from "./random";
import { useCanvas, type Draw } from "./useCanvas";

const CHALK = "#f3f0e6";
const CHALK_DIM = "rgba(243, 240, 230, 0.28)";
const CHALK_SOFT = "rgba(243, 240, 230, 0.6)";
const YELLOW = "#f0d264";
const RED = "#ff9a85";
const SHADE = "rgba(12, 24, 20, 0.55)";
const STRIP = "rgba(240, 210, 100, 0.13)";
const PAD = 22;

const COUNTS = [12, 24, 48, 96];
const SPEEDS = [
  { label: "Slow", ms: 1100 },
  { label: "Normal", ms: 550 },
  { label: "Fast", ms: 160 },
];

function fmt(d: number): string {
  return Number.isFinite(d) ? d.toFixed(3) : "∞";
}

/** The top-level combine step: the picture drawn on the board in class. */
function topStrip(steps: Step[]): number {
  for (let i = steps.length - 1; i >= 0; i--) {
    const s = steps[i];
    if (s.type === "strip" && s.depth === 0) return i;
  }
  return steps.length - 1;
}

function caption(s: Step, total: number): string {
  const size = s.hi - s.lo;
  switch (s.type) {
    case "start":
      return `${total} points, sorted by x. Press Play to run the algorithm.`;
    case "divide":
      return `Divide. Cut these ${size} points at the median x into halves of ${s.mid - s.lo} and ${s.hi - s.mid}.`;
    case "base":
      if (size < 2 || !s.best || s.best.a < 0) return "One point alone. Nothing to compare.";
      return `${size} points: few enough to compare directly. Closest here is ${fmt(s.best.d)}.`;
    case "strip":
      return `Combine. d₁ = ${fmt(s.left.d)} and d₂ = ${fmt(s.right.d)}, so t = ${fmt(s.t)}. ${s.strip.length} ${
        s.strip.length === 1 ? "point lies" : "points lie"
      } within t of the cut.`;
    case "check":
      return s.better
        ? `Strip pair with a y gap under t. Distance ${fmt(s.d)} beats the best so far.`
        : `Strip pair with a y gap under t. Distance ${fmt(s.d)} does not beat ${fmt(s.best ? s.best.d : Infinity)}.`;
    case "done":
      return `Closest pair among these ${size} points: ${fmt(s.best ? s.best.d : Infinity)}. Return to the caller.`;
    case "final":
      return `Done. The closest pair is ${fmt(s.best ? s.best.d : Infinity)} apart.`;
  }
}

const INITIAL_POINTS: Point2[] = scatter(24, seeded(2229));

export default function Board() {
  const [input, setInput] = useState<Point2[]>(INITIAL_POINTS);
  const [count, setCount] = useState(24);
  const [speed, setSpeed] = useState(550);
  const [playing, setPlaying] = useState(false);
  const recording = useMemo(() => recordClosestPair(input), [input]);
  const { points, steps } = recording;
  const [rawIndex, setIndex] = useState(() => topStrip(recordClosestPair(INITIAL_POINTS).steps));

  const last = steps.length - 1;
  const index = Math.min(rawIndex, last);
  const step = steps[index];
  const running = playing && index < last;

  const indexRef = useRef(index);
  useEffect(() => {
    indexRef.current = index;
  });

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      if (indexRef.current >= last) {
        setPlaying(false);
        return;
      }
      setIndex(indexRef.current + 1);
    }, speed);
    return () => window.clearInterval(id);
  }, [playing, speed, last]);

  function load(next: Point2[], at: "start" | "end") {
    setPlaying(false);
    setInput(next);
    setIndex(at === "start" ? 0 : recordClosestPair(next).steps.length - 1);
  }

  const draw: Draw = (ctx, W, H) => {
    const s = step;
    const sx = (x: number) => PAD + x * (W - 2 * PAD);
    const sy = (y: number) => H - PAD - y * (H - 2 * PAD);
    const edge = (i: number) => {
      if (i <= 0) return 0;
      if (i >= points.length) return W;
      return sx((points[i - 1].x + points[i].x) / 2);
    };
    const segment = (a: number, b: number, color: string, width: number, dash: number[] = []) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(sx(points[a].x), sy(points[a].y));
      ctx.lineTo(sx(points[b].x), sy(points[b].y));
      ctx.stroke();
      ctx.restore();
    };
    const dot = (i: number, color: string, r: number) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sx(points[i].x), sy(points[i].y), r, 0, Math.PI * 2);
      ctx.fill();
    };
    const label = (text: string, x: number, y: number, color: string, align: CanvasTextAlign = "left") => {
      ctx.font = '13px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.fillText(text, Math.max(8, Math.min(W - 8, x)), Math.max(10, Math.min(H - 10, y)));
    };

    const x0 = edge(s.lo);
    const x1 = edge(s.hi);

    // Strip of width 2t around the cut.
    if (s.type === "strip" || s.type === "check") {
      const half = Number.isFinite(s.t) ? s.t * (W - 2 * PAD) : W;
      const cx = sx(s.midX);
      const left = Math.max(x0, cx - half);
      const right = Math.min(x1, cx + half);
      ctx.fillStyle = STRIP;
      ctx.fillRect(left, 0, right - left, H);
      // The two t markers, drawn the way they are on the board.
      ctx.strokeStyle = YELLOW;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left, 16); ctx.lineTo(right, 16);
      ctx.moveTo(left, 11); ctx.lineTo(left, 21);
      ctx.moveTo(cx, 11); ctx.lineTo(cx, 21);
      ctx.moveTo(right, 11); ctx.lineTo(right, 21);
      ctx.stroke();
      if (cx - left > 22) label("t", (left + cx) / 2, 28, YELLOW, "center");
      if (right - cx > 22) label("t", (cx + right) / 2, 28, YELLOW, "center");
    }

    // Everything outside the current subproblem is shaded.
    ctx.fillStyle = SHADE;
    if (x0 > 0) ctx.fillRect(0, 0, x0, H);
    if (x1 < W) ctx.fillRect(x1, 0, W - x1, H);

    // The cut.
    if ("midX" in s && s.midX !== undefined) {
      ctx.save();
      ctx.strokeStyle = CHALK;
      ctx.lineWidth = 1.5;
      ctx.setLineDash(s.type === "divide" ? [] : [6, 6]);
      ctx.beginPath();
      ctx.moveTo(sx(s.midX), 0);
      ctx.lineTo(sx(s.midX), H);
      ctx.stroke();
      ctx.restore();
    }

    // Best pairs of the two halves.
    if (s.type === "strip") {
      const halves = [
        { best: s.left, name: "d₁" },
        { best: s.right, name: "d₂" },
      ];
      for (const { best, name } of halves) {
        if (best.a < 0) continue;
        segment(best.a, best.b, CHALK, 1.5);
        const a = points[best.a], b = points[best.b];
        label(name, sx((a.x + b.x) / 2) + 9, sy((a.y + b.y) / 2) - 9, CHALK);
      }
    }

    // Best pair known for this subproblem.
    const best = s.best && s.best.a >= 0 && s.type !== "strip" ? s.best : null;
    if (best) segment(best.a, best.b, YELLOW, s.type === "final" ? 3 : 2);

    // Pair being compared right now.
    if (s.type === "check" && !s.better) segment(s.pair[0], s.pair[1], RED, 1.5, [4, 5]);

    // Points.
    const inStrip = new Set<number>(s.type === "strip" || s.type === "check" ? s.strip : []);
    const hasStrip = s.type === "strip" || s.type === "check";
    for (let i = 0; i < points.length; i++) {
      const inside = i >= s.lo && i < s.hi;
      if (!inside) dot(i, CHALK_DIM, 3);
      else if (hasStrip && !inStrip.has(i)) dot(i, CHALK_SOFT, 3.5);
      else dot(i, CHALK, 4);
    }
    if (best) {
      dot(best.a, YELLOW, 5.5);
      dot(best.b, YELLOW, 5.5);
    }
    if (s.type === "check") {
      dot(s.pair[0], s.better ? YELLOW : RED, 5.5);
      dot(s.pair[1], s.better ? YELLOW : RED, 5.5);
    }
  };

  const canvasRef = useCanvas(draw);
  const n = points.length;
  const currentT = step.type === "strip" ? step.t : step.best ? step.best.d : Infinity;

  return (
    <div>
      <div className={styles.boardLayout}>
        <div className={styles.boardFrame}>
          <canvas
            ref={canvasRef}
            className={styles.boardCanvas}
            role="img"
            aria-label={`Closest pair animation. ${caption(step, n)}`}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = (e.clientX - rect.left - PAD) / (rect.width - 2 * PAD);
              const y = (rect.height - PAD - (e.clientY - rect.top)) / (rect.height - 2 * PAD);
              if (x < 0 || x > 1 || y < 0 || y > 1 || input.length >= 200) return;
              load([...input, { x, y }], "end");
            }}
          />
        </div>

        <aside className={styles.boardSide}>
          <p className={styles.stepCount}>
            Step {index + 1} of {steps.length}
          </p>
          <p className={styles.stepText} aria-live="polite">
            {caption(step, n)}
          </p>
          <dl className={styles.tally}>
            <div>
              <dt>Recursion depth</dt>
              <dd>{step.depth}</dd>
            </div>
            <div>
              <dt>Distances computed</dt>
              <dd>{step.comparisons}</dd>
            </div>
            <div>
              <dt>Brute force needs</dt>
              <dd>{(n * (n - 1)) / 2}</dd>
            </div>
            <div>
              <dt>Current t</dt>
              <dd>{fmt(currentT)}</dd>
            </div>
          </dl>
          <div className={styles.recurrence}>
            <p>T(n) ≤ 2T(n/2) + O(n)</p>
            <p>T(n) = O(n log n)</p>
          </div>
        </aside>
      </div>

      <div className={styles.boardControls}>
        <button
          type="button"
          className={`btn btn-chalk ${styles.playButton}`}
          onClick={() => {
            if (running) {
              setPlaying(false);
            } else {
              if (index >= last) setIndex(0);
              setPlaying(true);
            }
          }}
        >
          {running ? "Pause" : "Play"}
        </button>
        <button type="button" className="btn btn-chalk-quiet" onClick={() => { setIndex(0); setPlaying(true); }}>
          Restart
        </button>
        <button
          type="button"
          className="btn btn-chalk-quiet"
          disabled={index === 0}
          onClick={() => { setPlaying(false); setIndex(Math.max(0, index - 1)); }}
        >
          Back
        </button>
        <button
          type="button"
          className="btn btn-chalk-quiet"
          disabled={index === last}
          onClick={() => { setPlaying(false); setIndex(Math.min(last, index + 1)); }}
        >
          Next
        </button>
        <label className={styles.scrub}>
          <span className="sr-only">Step</span>
          <input
            type="range"
            min={0}
            max={last}
            value={index}
            onChange={(e) => { setPlaying(false); setIndex(Number(e.target.value)); }}
          />
        </label>
        <label className={styles.chalkField}>
          <span>Points</span>
          <select
            value={count}
            onChange={(e) => {
              const next = Number(e.target.value);
              setCount(next);
              load(scatter(next, Math.random), "start");
            }}
          >
            {COUNTS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className={styles.chalkField}>
          <span>Speed</span>
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {SPEEDS.map((s) => (
              <option key={s.ms} value={s.ms}>{s.label}</option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn-chalk-quiet" onClick={() => load(scatter(count, Math.random), "start")}>
          New points
        </button>
      </div>
      <p className={styles.boardHint}>Click anywhere on the board to add your own point.</p>
    </div>
  );
}
