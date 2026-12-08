"use client";

import { useRef, useState } from "react";

import styles from "./algo.module.css";
import { seeded } from "./random";
import { useCanvas, type Draw } from "./useCanvas";

type V3 = [number, number, number];

const N = 160;
const CUT = 0; // the cutting plane is x0 = 0 in a cube that runs from -0.5 to 0.5
const TILT = 0.42;

const POINTS: V3[] = (() => {
  const rand = seeded(314);
  const out: V3[] = [];
  for (let i = 0; i < N; i++) out.push([rand() - 0.5, rand() - 0.5, rand() - 0.5]);
  return out;
})();

const CUBE_EDGES: [V3, V3][] = (() => {
  const edges: [V3, V3][] = [];
  const s = [-0.5, 0.5];
  for (const a of s) for (const b of s) {
    edges.push([[-0.5, a, b], [0.5, a, b]]);
    edges.push([[a, -0.5, b], [a, 0.5, b]]);
    edges.push([[a, b, -0.5], [a, b, 0.5]]);
  }
  return edges;
})();

function planeAt(x: number): V3[] {
  return [[x, -0.5, -0.5], [x, 0.5, -0.5], [x, 0.5, 0.5], [x, -0.5, 0.5]];
}

export default function SlabDiagram() {
  const [t, setT] = useState(0.12);
  const [angle, setAngle] = useState(-0.62);
  const drag = useRef<{ x: number; angle: number } | null>(null);

  const inSlab = POINTS.map((p) => Math.abs(p[0] - CUT) <= t);
  const count = inSlab.filter(Boolean).length;

  const draw: Draw = (ctx, W, H) => {
    const scale = Math.min(W, H) * 0.56;
    const cx = W / 2, cy = H / 2 + 6;
    const ca = Math.cos(angle), sa = Math.sin(angle);
    const ct = Math.cos(TILT), st = Math.sin(TILT);
    const project = (p: V3): [number, number, number] => {
      const x = p[0] * ca + p[2] * sa;
      const z = -p[0] * sa + p[2] * ca;
      const y = p[1] * ct - z * st;
      const depth = p[1] * st + z * ct;
      return [cx + x * scale, cy - y * scale, depth];
    };
    const path = (corners: V3[]) => {
      ctx.beginPath();
      corners.forEach((c, i) => {
        const [x, y] = project(c);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
    };

    // cube
    ctx.strokeStyle = "#d2d2d7";
    ctx.lineWidth = 1;
    for (const [a, b] of CUBE_EDGES) {
      const [x0, y0] = project(a), [x1, y1] = project(b);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    // points outside the slab
    for (let i = 0; i < N; i++) {
      if (inSlab[i]) continue;
      const [x, y] = project(POINTS[i]);
      ctx.fillStyle = "#c7c7cc";
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // the slab: two faces at distance t from the cut
    const lo = Math.max(-0.5, CUT - t), hi = Math.min(0.5, CUT + t);
    for (const x of [lo, hi]) {
      path(planeAt(x));
      ctx.fillStyle = "rgba(0, 102, 204, 0.07)";
      ctx.fill();
      ctx.strokeStyle = "rgba(0, 102, 204, 0.55)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // the cut itself
    ctx.save();
    path(planeAt(CUT));
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = "#1d1d1f";
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();

    // points inside the slab
    for (let i = 0; i < N; i++) {
      if (!inSlab[i]) continue;
      const [x, y] = project(POINTS[i]);
      ctx.fillStyle = "#1d1d1f";
      ctx.beginPath();
      ctx.arc(x, y, 3.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // thickness mark along the top front edge
    const a = project([lo, 0.5, 0.5]), b = project([hi, 0.5, 0.5]);
    ctx.strokeStyle = "#0066cc";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1] - 12);
    ctx.lineTo(b[0], b[1] - 12);
    ctx.stroke();
    ctx.font = '13px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = "#0066cc";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText("2t", (a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 16);

    // axis name
    const ax = project([0.5, -0.5, 0.5]);
    ctx.fillStyle = "#6e6e73";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("coordinate 0", Math.min(W - 96, ax[0] + 8), Math.min(H - 18, ax[1] + 6));
  };

  const canvasRef = useCanvas(draw);

  return (
    <figure className={styles.slabFigure}>
      <canvas
        ref={canvasRef}
        className={styles.slabCanvas}
        role="img"
        aria-label={`A cube of ${N} points cut by a plane. ${count} points lie in the slab of thickness 2t around the plane.`}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, angle };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          setAngle(drag.current.angle + (e.clientX - drag.current.x) * 0.008);
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
      />
      <figcaption className={styles.slabCaption}>
        <p aria-live="polite">
          <strong className="nums">{count}</strong> of {N} points lie in the slab. Only these can form a pair
          across the cut.
        </p>
        <div className={styles.slabControls}>
          <label>
            <span className="field-label">Slab half-thickness t</span>
            <input type="range" min={0.02} max={0.5} step={0.01} value={t} onChange={(e) => setT(Number(e.target.value))} />
          </label>
          <label>
            <span className="field-label">Rotate (or drag the picture)</span>
            <input type="range" min={-1.5} max={1.5} step={0.01} value={Math.max(-1.5, Math.min(1.5, angle))} onChange={(e) => setAngle(Number(e.target.value))} />
          </label>
        </div>
      </figcaption>
    </figure>
  );
}
