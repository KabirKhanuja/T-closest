"use client";

import { useEffect, useRef, useState } from "react";

import styles from "./algo.module.css";
import { seeded } from "./random";
import { useCanvas, type Draw } from "./useCanvas";

/**
 * From the plane to K coordinates, as a picture.
 *
 * Every coordinate is used once, in order. All but the last are "cut, keep
 * the slab": only points within t of the cut stay. The last one is "sort and
 * sweep". The first three coordinates are drawn as a box (a flat square when
 * K = 2). Each coordinate also has its own line on the right, which is the
 * only way to show the 4th coordinate onward.
 *
 * Nothing plays by itself: each step is drawn when it is chosen, and the box
 * turns when it is dragged.
 *
 * The picture follows one cut per coordinate. The algorithm does the same
 * inside every half.
 */
const MAX_K = 9;
const T = 0.2; // half thickness of every slab; coordinates run from -0.5 to 0.5
const STEP_MS = 1400; // how long one step takes to draw
const SWEEP_MS = 3600; // one pass of the sliding window, which repeats
const HI = "0, 102, 204"; // highlight colour

/* ------------------------------ the points ------------------------------ */

const POINTS: number[][] = (() => {
  const rand = seeded(2024);
  const out: number[][] = [];
  for (let i = 0; i < 158; i++) {
    const p: number[] = [];
    for (let j = 0; j < MAX_K; j++) {
      // The first three coordinates are spread evenly. The rest bunch a
      // little toward the middle, so that some points survive to the end.
      p.push(j < 3 ? rand() - 0.5 : (rand() + rand() + rand()) / 3 - 0.5);
    }
    out.push(p);
  }
  // One close pair on opposite sides of the first cut, for the last step.
  out.push([-0.035, 0.05, -0.03, 0.02, -0.04, 0.03, 0.01, -0.02, 0.04]);
  out.push([0.04, 0.085, 0.02, -0.01, -0.07, 0.06, 0.04, 0.01, 0.07]);
  return out;
})();
const N = POINTS.length;

/** The first coordinate on which a point lies outside the slab (MAX_K if none). */
const FIRST_FAIL: number[] = POINTS.map((p) => {
  const j = p.findIndex((v) => Math.abs(v) > T);
  return j === -1 ? MAX_K : j;
});

/** Points that passed the slabs of coordinates 0 .. j-1. */
const BEFORE: number[][] = Array.from({ length: MAX_K + 1 }, (_, j) =>
  POINTS.map((_, i) => i).filter((i) => FIRST_FAIL[i] >= j),
);

function dist(a: number[], b: number[], K: number): number {
  let s = 0;
  for (let k = 0; k < K; k++) s += (a[k] - b[k]) ** 2;
  return Math.sqrt(s);
}

/** For each K: the closest pair across the first cut among the points that reach the sweep. */
const BEST: Record<number, [number, number]> = (() => {
  const out: Record<number, [number, number]> = {};
  for (let K = 2; K <= MAX_K; K++) {
    const S = BEFORE[K - 1];
    let best = Infinity;
    out[K] = [N - 2, N - 1];
    for (const a of S) for (const b of S) {
      if (POINTS[a][0] >= 0 || POINTS[b][0] < 0) continue;
      const d = dist(POINTS[a], POINTS[b], K);
      if (d < best) { best = d; out[K] = [a, b]; }
    }
  }
  return out;
})();

/** For each K: the closest pair inside the left half and inside the right half of the first cut. */
const HALF_BEST: Record<number, [[number, number], [number, number]]> = (() => {
  const out: Record<number, [[number, number], [number, number]]> = {};
  for (let K = 2; K <= MAX_K; K++) {
    const sides: [number, number][] = [];
    for (const right of [false, true]) {
      const ids = POINTS.map((_, i) => i).filter((i) => i < N - 2 && (POINTS[i][0] >= 0) === right);
      let best = Infinity, pair: [number, number] = [ids[0], ids[1]];
      for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
        const d = dist(POINTS[ids[a]], POINTS[ids[b]], K);
        if (d < best) { best = d; pair = [ids[a], ids[b]]; }
      }
      sides.push(pair);
    }
    out[K] = [sides[0], sides[1]];
  }
  return out;
})();

/**
 * The steps for a given K. The first coordinate is shown in three moves
 * (cut, solve the halves, keep the slab). Later coordinates repeat the same
 * three moves in one step. The last coordinate is the sweep.
 */
type Mode = "cut" | "halves" | "slab" | "again" | "sweep" | "measure";
interface Step { coord: number; mode: Mode }

function stepsFor(K: number): Step[] {
  const out: Step[] = [{ coord: 0, mode: "cut" }, { coord: 0, mode: "halves" }, { coord: 0, mode: "slab" }];
  for (let j = 1; j < K - 1; j++) out.push({ coord: j, mode: "again" });
  out.push({ coord: K - 1, mode: "sweep" }, { coord: K, mode: "measure" });
  return out;
}

const coordName = (j: number) => (j < 3 ? "xyz"[j] : String(j + 1));
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => v * v * (3 - 2 * v);

/* ------------------------------ the picture ----------------------------- */

type V3 = [number, number, number];

function Picture({ K, at, stepKey, running }: { K: number; at: Step; stepKey: string; running: boolean }) {
  // `start` is when the current step began, `lift` is 0 for a flat square and 1 for a box.
  const [frame, setFrame] = useState({ key: "", start: 0, now: 0, lift: 1 });
  const [view, setView] = useState({ angle: -0.62, tilt: 0.42 });
  const drag = useRef<{ x: number; y: number; angle: number; tilt: number } | null>(null);
  const key = stepKey;
  const step = at.coord;
  const mode = at.mode;

  useEffect(() => {
    if (!running) return;
    let id = 0;
    const tick = (now: number) => {
      setFrame((f) => ({
        key,
        start: f.key === key ? f.start : now,
        now,
        lift: f.lift + ((K === 2 ? 0 : 1) - f.lift) * 0.07,
      }));
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [key, K, running]);

  const fresh = frame.key === key;
  const p = fresh ? clamp01((frame.now - frame.start) / STEP_MS) : 0;
  // `appear`: the cut is drawn. `shrink`: the slab closes in.
  const appear = mode === "cut" || mode === "again" || mode === "measure" ? ease(clamp01(p * 2.5)) : 1;
  const shrink = mode === "slab" ? ease(clamp01(p * 1.4)) : mode === "again" ? ease(clamp01((p - 0.4) / 0.6)) : 0;
  const lift = frame.lift;

  const last = K - 1;
  const sweeping = mode === "sweep";
  const finished = mode === "measure";
  const cutting = step < last;
  const closing = mode === "slab" || mode === "again";
  // The window keeps sliding for as long as the sweep step is shown.
  const pass = fresh ? ((frame.now - frame.start) % SWEEP_MS) / SWEEP_MS : 0;
  const windowLo = -0.5 + pass * (1 - T);

  const draw: Draw = (ctx, W, H) => {
    const angle = view.angle * lift;
    const tilt = view.tilt * lift;
    const scale = Math.min(W, H) * (0.8 - 0.3 * lift);
    const cx = W / 2, cy = H / 2 + 4;
    const ca = Math.cos(angle), sa = Math.sin(angle), ct = Math.cos(tilt), st = Math.sin(tilt);
    const project = (q: V3): [number, number] => {
      const z0 = q[2] * lift;
      const x = q[0] * ca + z0 * sa;
      const z = -q[0] * sa + z0 * ca;
      return [cx + x * scale, cy - (q[1] * ct - z * st) * scale];
    };
    const line = (a: V3, b: V3) => {
      const [x0, y0] = project(a), [x1, y1] = project(b);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    const box = (lo: V3, hi: V3, fill: string | null, stroke: string, width: number) => {
      const c = (i: number): V3 => [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]];
      if (fill) {
        ctx.fillStyle = fill;
        for (const f of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) {
          ctx.beginPath();
          f.forEach((i, n) => { const [x, y] = project(c(i)); if (n === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) line(c(a), c(b));
    };
    const dot = (i: number, r: number, colour: string) => {
      const q = POINTS[i];
      const [x, y] = project([q[0], q[1], q[2]]);
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };

    // the whole space
    box([-0.5, -0.5, -0.5], [0.5, 0.5, 0.5], null, "#d2d2d7", 1);

    // How far each drawn coordinate has closed in. Only "cut" coordinates close.
    const half = (j: number) => {
      if (j >= last) return 0.5;
      if (j < step) return T;
      if (j === step) return 0.5 + (T - 0.5) * shrink;
      return 0.5;
    };
    const h: V3 = [half(0), half(1), half(2)];

    // points that are out
    for (let i = 0; i < N; i++) {
      const fail = FIRST_FAIL[i] < last ? FIRST_FAIL[i] : MAX_K;
      if (fail < step) dot(i, 2.2, "#d5d5da");
    }

    // each half solved on its own: its closest pair
    if (mode === "halves") {
      const a = ease(clamp01(p * 2));
      box([-0.5, -0.5, -0.5], [0, 0.5, 0.5], `rgba(184, 135, 0, ${0.07 * a})`, "rgba(184, 135, 0, 0)", 0);
      box([0, -0.5, -0.5], [0.5, 0.5, 0.5], `rgba(29, 122, 70, ${0.06 * a})`, "rgba(29, 122, 70, 0)", 0);
    }

    // the region still in play
    if (step > 0 || shrink > 0) {
      box([-h[0], -h[1], -h[2]], [h[0], h[1], h[2]], `rgba(${HI}, 0.045)`, `rgba(${HI}, 0.7)`, 1.4);
    }

    // the cut being made now, if it is one of the drawn coordinates
    if (cutting && step < 3) {
      const lo: V3 = [-h[0], -h[1], -h[2]], hi: V3 = [h[0], h[1], h[2]];
      lo[step] = 0; hi[step] = 0;
      for (const j of [0, 1, 2]) if (j !== step && j >= step) { lo[j] = -0.5; hi[j] = 0.5; }
      ctx.save();
      ctx.globalAlpha = appear;
      ctx.setLineDash([6, 5]);
      box(lo, hi, "rgba(29, 29, 31, 0.05)", "#1d1d1f", 1.3);
      ctx.restore();
    }

    // the sliding window of the sweep, if its coordinate is drawn
    if (sweeping && last < 3) {
      const lo: V3 = [-h[0], -h[1], -h[2]], hi: V3 = [h[0], h[1], h[2]];
      lo[last] = windowLo; hi[last] = windowLo + T;
      box(lo, hi, `rgba(${HI}, 0.16)`, `rgba(${HI}, 0.9)`, 1.2);
    }

    // points still in play
    const inWindow: number[] = [];
    for (let i = 0; i < N; i++) {
      const fail = FIRST_FAIL[i] < last ? FIRST_FAIL[i] : MAX_K;
      if (fail < step) continue;
      if (fail === step && cutting && closing) { // leaving during this step
        ctx.globalAlpha = 1 - shrink * 0.86;
        dot(i, 3.4 - shrink, "#1d1d1f");
        ctx.globalAlpha = 1;
        continue;
      }
      const v = POINTS[i][last];
      if (sweeping && v >= windowLo && v <= windowLo + T) { inWindow.push(i); continue; }
      dot(i, 3.4, "#1d1d1f");
    }

    // the closest pair of each half, labelled d1 and d2
    if (mode === "halves") {
      const grow = ease(clamp01(p * 2 - 0.6));
      const colours = ["#b88700", "#1d7a46"];
      HALF_BEST[K].forEach(([a, b], side) => {
        const A = POINTS[a], B = POINTS[b];
        const [x0, y0] = project([A[0], A[1], A[2]]), [x1, y1] = project([B[0], B[1], B[2]]);
        ctx.globalAlpha = grow;
        ctx.strokeStyle = colours[side];
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        dot(a, 4.6, colours[side]);
        dot(b, 4.6, colours[side]);
        ctx.beginPath();
        ctx.arc((x0 + x1) / 2, (y0 + y1) / 2, 11 + 5 * grow, 0, Math.PI * 2);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = '600 15px ui-monospace, "SF Mono", Menlo, monospace';
        ctx.fillStyle = colours[side];
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText(side === 0 ? "d₁" : "d₂", (x0 + x1) / 2, (y0 + y1) / 2 - 20);
        ctx.globalAlpha = 1;
      });
    }

    // pairs that share the window and turn out to be close
    if (sweeping) {
      ctx.strokeStyle = `rgba(${HI}, 0.55)`;
      ctx.lineWidth = 1;
      for (const a of inWindow) for (const b of inWindow) {
        if (POINTS[a][0] >= 0 || POINTS[b][0] < 0) continue;
        if (dist(POINTS[a], POINTS[b], K) > T) continue;
        const A = POINTS[a], B = POINTS[b];
        line([A[0], A[1], A[2]], [B[0], B[1], B[2]]);
      }
      for (const i of inWindow) dot(i, 3.6, `rgb(${HI})`);
    }

    // the pair that is measured at the end
    if (finished) {
      const [a, b] = BEST[K];
      const A = POINTS[a], B = POINTS[b];
      ctx.strokeStyle = `rgb(${HI})`;
      ctx.lineWidth = 2.4;
      line([A[0], A[1], A[2]], [B[0], B[1], B[2]]);
      for (const i of [a, b]) {
        dot(i, 5, `rgb(${HI})`);
        const [x, y] = project([POINTS[i][0], POINTS[i][1], POINTS[i][2]]);
        ctx.strokeStyle = `rgba(${HI}, ${0.5 * appear})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x, y, 9 + 4 * appear, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // axis names
    ctx.font = '600 14px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = "#6e6e73";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = (text: string, at: V3, dx: number, dy: number, alpha = 1) => {
      const [x, y] = project(at);
      ctx.globalAlpha = alpha;
      ctx.fillText(text, x + dx, y + dy);
      ctx.globalAlpha = 1;
    };
    label("x", [0, -0.5, 0.5], 0, 18);
    label("y", [-0.5, 0, 0.5], -16, 0);
    label("z", [0.5, -0.5, 0], 16, 10, clamp01(lift * 2 - 1));
  };

  const canvasRef = useCanvas(draw);
  const left = finished ? 2 : BEFORE[Math.min(step, last)].length;

  return (
    <canvas
      ref={canvasRef}
      className={`${styles.dimCanvas} ${K > 2 ? styles.dimCanvasTurn : ""}`}
      role="img"
      aria-label={`${N} points drawn in ${K === 2 ? "a square" : "a box that can be dragged to turn it"}. ${left} are still in play.`}
      onPointerDown={(e) => {
        if (K === 2) return;
        drag.current = { x: e.clientX, y: e.clientY, angle: view.angle, tilt: view.tilt };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        setView({
          angle: d.angle + (e.clientX - d.x) * 0.008,
          tilt: Math.max(-1.2, Math.min(1.2, d.tilt + (e.clientY - d.y) * 0.006)),
        });
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
    />
  );
}

/* ---------------------------- the whole figure --------------------------- */

function captionFor(K: number, at: Step): React.ReactNode {
  const { coord, mode } = at;
  const flat = K === 2;
  if (mode === "measure") {
    return (
      <>
        <strong>Measure.</strong> Only the few pairs that shared a window have their real distance worked out, using
        all {K} coordinates. The blue pair is the closest one across the cut.
        {flat ? " This is exactly the strip from the board." : ""}
      </>
    );
  }
  if (mode === "sweep") {
    return (
      <>
        <strong>Only {coordName(coord)} is left.</strong> The points that remain are already close in every earlier
        coordinate. Sort them on {coordName(coord)} and slide a window of size t along it. Only points inside the
        window together are compared.
      </>
    );
  }
  if (mode === "cut") {
    return (
      <>
        <strong>1. Sort by x and cut in the middle.</strong> The dashed {flat ? "line" : "wall"} has half the points on
        each side.
      </>
    );
  }
  if (mode === "halves") {
    return (
      <>
        <strong>2. Solve each half on its own.</strong> Each half runs this same method and reports its closest pair:
        d₁ on the left, d₂ on the right. Call the smaller one t. Nothing has compared a left point with a right point
        yet.
      </>
    );
  }
  if (mode === "slab") {
    return (
      <>
        <strong>3. Make the {flat ? "strip" : "slab"}.</strong> A left point and a right point can only be closer than
        t if both are within t of the cut. So keep the points within t on each side and drop the rest. What is left is
        the blue {flat ? "strip" : "slab"}, 2t thick.
      </>
    );
  }
  if (coord === 1) {
    return (
      <>
        <strong>Inside the slab, the same three moves on y.</strong> The slab points are all close in x, so x cannot
        separate them any more. Cut them in the middle of y, solve the two parts, keep only the points within t of
        this new cut. The slab becomes a thin column.
      </>
    );
  }
  if (coord === 2) {
    return (
      <>
        <strong>Inside the column, the same three moves on z.</strong> The column shrinks to a small box. Every point
        in it is close to the others in x, y and z.
      </>
    );
  }
  return (
    <>
      <strong>Coordinate {coord + 1} cannot be drawn, but it is the same three moves.</strong> Its line on the right
      shows the points still in play. Those far from its cut drop out, which is why points vanish from inside the box.
    </>
  );
}

/** The recurrence, one piece per move, for the problem being worked on. */
function Recurrence({ K, at }: { K: number; at: Step }) {
  const r = K - at.coord; // coordinates this problem still has
  if (at.mode === "measure") {
    return (
      <div className={styles.dimRec}>
        <span className={styles.dimRecOn}>
          <b>T(n, {K}) = O(n log<sup>{K}</sup> n)</b>
          <small>each coordinate added one more log n</small>
        </span>
      </div>
    );
  }
  if (at.mode === "sweep") {
    return (
      <div className={styles.dimRec}>
        <span className={styles.dimRecOn}>
          <b>T(n, 1) = O(n log n)</b>
          <small>one coordinate: a sort and one sweep</small>
        </span>
      </div>
    );
  }
  const on = (m: Mode[]) => (m.includes(at.mode) ? styles.dimRecOn : "");
  return (
    <div className={styles.dimRec}>
      <span className={on(["cut"])}>
        <b>T(n, {r})</b>
        <small>this problem, {r} coordinates</small>
      </span>
      <i>≤</i>
      <span className={on(["halves", "again"])}>
        <b>2T(n/2, {r})</b>
        <small>the two halves</small>
      </span>
      <i>+</i>
      <span className={on(["slab", "again"])}>
        <b>T(n, {r - 1})</b>
        <small>the slab, {r - 1} coordinate{r - 1 === 1 ? "" : "s"}</small>
      </span>
    </div>
  );
}

export default function DimensionSteps() {
  const [K, setK] = useState(3);
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  const last = K - 1;
  const steps = stepsFor(K);
  const at = steps[Math.min(step, steps.length - 1)];
  const atEnd = at.mode === "measure";
  const firstStepOf = (j: number) => steps.findIndex((x) => x.coord === j);

  // Draw only while on screen.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const seen = new IntersectionObserver((entries) => setVisible(entries.some((e) => e.isIntersecting)), { threshold: 0.05 });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  const go = (s: number) => setStep(Math.max(0, Math.min(steps.length - 1, s)));
  const choose = (k: number) => { setK(k); setStep(0); };
  const stepLabel = (x: Step) =>
    x.mode === "cut" ? "Cut on x"
      : x.mode === "halves" ? "Solve the halves"
        : x.mode === "slab" ? (K === 2 ? "Keep the strip" : "Keep the slab")
          : x.mode === "again" ? `Same on ${coordName(x.coord)}`
            : x.mode === "sweep" ? `Sweep on ${coordName(x.coord)}`
              : "Measure";
  const [bestA, bestB] = BEST[K];

  return (
    <div className={styles.dimLab} ref={root}>
      <div className={styles.dimBar}>
        <div>
          <span className="field-label" id="dim-k">Number of coordinates, K</span>
          <div className="seg" role="group" aria-labelledby="dim-k">
            {[2, 3, 4, 5, 6, 7, 8, 9].map((k) => (
              <button key={k} type="button" aria-pressed={k === K} onClick={() => choose(k)}>{k}</button>
            ))}
          </div>
        </div>
        <div className={styles.dimButtons}>
          <button type="button" className="btn btn-quiet" onClick={() => go(step - 1)} disabled={step === 0}>Back</button>
          <button type="button" className="btn btn-primary" onClick={() => go(step + 1)} disabled={atEnd}>Next</button>
        </div>
      </div>

      <ol className={styles.dimSteps} aria-label="Steps">
        {steps.map((x, i) => (
          <li key={i}>
            <button type="button" aria-current={i === step ? "step" : undefined} className={i < step ? styles.dimStepDone : ""} onClick={() => go(i)}>
              <span>{i + 1}</span>{stepLabel(x)}
            </button>
          </li>
        ))}
      </ol>

      <div className={styles.dimMain}>
        <div className={styles.dimStage}>
          <Picture K={K} at={at} stepKey={`${K}-${step}`} running={visible} />
          <p className={styles.dimCaption} aria-live="polite">{captionFor(K, at)}</p>
          <Recurrence K={K} at={at} />
        </div>

        <ol className={styles.dimRows}>
          {Array.from({ length: K }, (_, j) => {
            const state = at.coord > j ? "done" : at.coord === j ? "now" : "wait";
            const closed = state === "done" || (state === "now" && (at.mode === "slab" || at.mode === "again"));
            const isLast = j === last;
            const shownPoints = BEFORE[j];
            const leftAfter = isLast ? null : BEFORE[j + 1].length;
            return (
              <li key={`${K}-${j}`} className={`${styles.dimRow} ${styles[`dimRow_${state}`]} ${closed ? styles.dimRowClosed : ""} ${at.mode === "again" ? styles.dimRowLate : ""}`}>
                <button type="button" className={styles.dimRowHead} onClick={() => go(firstStepOf(j))} aria-label={`Go to coordinate ${coordName(j)}`}>
                  <span className={styles.dimRowName}>{coordName(j)}</span>
                  <span className={styles.dimRowJob}>{isLast ? "sort and sweep" : "cut, keep the slab"}</span>
                </button>
                <div className={styles.dimTrack} aria-hidden="true">
                  {!isLast && <i className={styles.dimBand} />}
                  {!isLast && <i className={styles.dimCut} />}
                  {isLast && state === "now" && <i key={step} className={styles.dimWindow} />}
                  {shownPoints.map((i) => {
                    const v = POINTS[i][j];
                    const out = !isLast && Math.abs(v) > T;
                    const best = atEnd && (i === bestA || i === bestB);
                    return (
                      <b
                        key={i}
                        className={`${out ? styles.dimDotOut : ""} ${best ? styles.dimDotBest : ""}`}
                        style={{ left: `${(v + 0.5) * 100}%`, top: `${18 + ((i * 37) % 64)}%` }}
                      />
                    );
                  })}
                </div>
                <span className={styles.dimRowCount}>
                  {state === "wait" ? "" : isLast ? (atEnd ? "1 pair" : `${shownPoints.length} left`) : closed ? `${leftAfter} left` : `${shownPoints.length} points`}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <p className={styles.dimNote}>
        {K > 2 ? "Drag the box to turn it. " : ""}{N} made-up points. To keep the slab visible, t is drawn much larger than d₁ and d₂ really are here. The
        picture follows one cut per coordinate. The algorithm does the same thing inside every half.
      </p>
    </div>
  );
}
