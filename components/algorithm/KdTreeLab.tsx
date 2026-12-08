"use client";

import { useMemo, useState } from "react";

import { BoundedHeap } from "@/lib/algo/heap";
import { KdTree } from "@/lib/algo/kdtree";

import styles from "./algo.module.css";
import { scatter, seeded, type XY } from "./random";
import { useCanvas, type Draw } from "./useCanvas";

type Box = [number, number, number, number]; // x0, y0, x1, y1

interface Search {
  visited: Set<number>;
  nearest: { id: number; dist: number }[];
  /** Regions the search decided not to enter, with how many points each holds. */
  skipped: { box: Box; points: number }[];
  /** Distance to the T-th nearest point found. */
  radius: number;
}

/**
 * The same search as KdTree.nearest, repeated here so that the regions it
 * skips can be recorded and drawn.
 */
function search(tree: KdTree, q: [number, number], T: number): Search {
  const { X, ids, axis } = tree;
  const heap = new BoundedHeap(T);
  const visited = new Set<number>();
  const skipped: Search["skipped"] = [];

  const go = (lo: number, hi: number, box: Box): void => {
    if (lo >= hi) return;
    const mid = (lo + hi) >> 1;
    const id = ids[mid];
    visited.add(id);
    const dx = q[0] - X[id * 2], dy = q[1] - X[id * 2 + 1];
    heap.offer(dx * dx + dy * dy, id, -1);

    const ax = axis[mid];
    const c = X[id * 2 + ax];
    const lowBox: Box = ax === 0 ? [box[0], box[1], c, box[3]] : [box[0], box[1], box[2], c];
    const highBox: Box = ax === 0 ? [c, box[1], box[2], box[3]] : [box[0], c, box[2], box[3]];
    const gap = q[ax] - c;
    const near = gap < 0 ? { lo, hi: mid, box: lowBox } : { lo: mid + 1, hi, box: highBox };
    const far = gap < 0 ? { lo: mid + 1, hi, box: highBox } : { lo, hi: mid, box: lowBox };

    go(near.lo, near.hi, near.box);
    if (gap * gap <= heap.bound()) go(far.lo, far.hi, far.box);
    else if (far.hi > far.lo) skipped.push({ box: far.box, points: far.hi - far.lo });
  };

  go(0, tree.n, [0, 0, 1, 1]);
  const nearest = heap.sorted().map((e) => ({ id: e.a, dist: e.dist }));
  return { visited, nearest, skipped, radius: nearest.length ? nearest[nearest.length - 1].dist : 0 };
}

const PAD = 14;
const COUNTS = [30, 60, 120, 240];
const INITIAL: XY[] = scatter(60, seeded(4242));

export default function KdTreeLab() {
  const [points, setPoints] = useState<XY[]>(INITIAL);
  const [query, setQuery] = useState<[number, number]>([0.63, 0.42]);
  const [T, setT] = useState(3);
  const [showLines, setShowLines] = useState(true);

  const tree = useMemo(() => {
    const X = new Float64Array(points.length * 2);
    points.forEach((p, i) => {
      X[i * 2] = p.x;
      X[i * 2 + 1] = p.y;
    });
    return new KdTree(X, points.length, 2);
  }, [points]);

  const result = useMemo(() => search(tree, query, T), [tree, query, T]);
  const n = points.length;
  const skippedPoints = n - result.visited.size;

  const draw: Draw = (ctx, W, H) => {
    const w = W - 2 * PAD, h = H - 2 * PAD;
    const sx = (x: number) => PAD + x * w;
    const sy = (y: number) => PAD + (1 - y) * h;

    // regions the search never entered
    ctx.fillStyle = "#ededf0";
    for (const { box } of result.skipped) {
      ctx.fillRect(sx(box[0]), sy(box[3]), sx(box[2]) - sx(box[0]), sy(box[1]) - sy(box[3]));
    }

    // splitting lines
    if (showLines) {
      const lines = (lo: number, hi: number, box: Box, depth: number): void => {
        if (lo >= hi) return;
        const mid = (lo + hi) >> 1;
        const id = tree.ids[mid];
        const ax = tree.axis[mid];
        const c = tree.X[id * 2 + ax];
        ctx.strokeStyle = depth === 0 ? "#1d1d1f" : depth < 3 ? "#8e8e93" : "#c7c7cc";
        ctx.lineWidth = depth === 0 ? 1.5 : 1;
        ctx.beginPath();
        if (ax === 0) {
          ctx.moveTo(sx(c), sy(box[1]));
          ctx.lineTo(sx(c), sy(box[3]));
        } else {
          ctx.moveTo(sx(box[0]), sy(c));
          ctx.lineTo(sx(box[2]), sy(c));
        }
        ctx.stroke();
        lines(lo, mid, ax === 0 ? [box[0], box[1], c, box[3]] : [box[0], box[1], box[2], c], depth + 1);
        lines(mid + 1, hi, ax === 0 ? [c, box[1], box[2], box[3]] : [box[0], c, box[2], box[3]], depth + 1);
      };
      lines(0, tree.n, [0, 0, 1, 1], 0);
    }

    // frame
    ctx.strokeStyle = "#1d1d1f";
    ctx.lineWidth = 1;
    ctx.strokeRect(PAD + 0.5, PAD + 0.5, w - 1, h - 1);

    // the circle through the T-th nearest point: a region is entered only if
    // its splitting line reaches inside this circle
    const qx = sx(query[0]), qy = sy(query[1]);
    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD, PAD, w, h);
    ctx.clip();
    ctx.strokeStyle = "#0066cc";
    ctx.lineWidth = 1.25;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.ellipse(qx, qy, result.radius * w, result.radius * h, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // links to the T nearest
    ctx.strokeStyle = "#0066cc";
    ctx.lineWidth = 1.5;
    for (const nb of result.nearest) {
      ctx.beginPath();
      ctx.moveTo(qx, qy);
      ctx.lineTo(sx(points[nb.id].x), sy(points[nb.id].y));
      ctx.stroke();
    }

    // points
    const isNearest = new Set(result.nearest.map((nb) => nb.id));
    for (let i = 0; i < n; i++) {
      const x = sx(points[i].x), y = sy(points[i].y);
      if (isNearest.has(i)) {
        ctx.fillStyle = "#0066cc";
        ctx.beginPath();
        ctx.arc(x, y, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (result.visited.has(i)) {
        ctx.fillStyle = "#d9480f";
        ctx.beginPath();
        ctx.arc(x, y, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#a1a1a6";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // the query: a cross
    ctx.strokeStyle = "#1d1d1f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(qx - 7, qy - 7); ctx.lineTo(qx + 7, qy + 7);
    ctx.moveTo(qx - 7, qy + 7); ctx.lineTo(qx + 7, qy - 7);
    ctx.stroke();
  };

  const canvasRef = useCanvas(draw);

  return (
    <div className={styles.kdLayout}>
      <div>
        <canvas
          ref={canvasRef}
          className={styles.kdCanvas}
          role="img"
          aria-label={`k‑d tree over ${n} points. The search visited ${result.visited.size} points and skipped ${skippedPoints}.`}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = (e.clientX - rect.left - PAD) / (rect.width - 2 * PAD);
            const y = 1 - (e.clientY - rect.top - PAD) / (rect.height - 2 * PAD);
            setQuery([Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))]);
          }}
        />
        <ul className={styles.kdLegend}>
          <li><b className={styles.keyQuery} aria-hidden="true">×</b>query</li>
          <li><i className={styles.keyNearest} />T nearest</li>
          <li><i className={styles.keyVisited} />visited</li>
          <li><i className={styles.keyUnvisited} />never looked at</li>
          <li><i className={styles.keySkipped} />region skipped</li>
        </ul>
      </div>

      <div className={styles.kdSide}>
        <p className={styles.kdCount} aria-live="polite">
          <strong className="nums">{result.visited.size}</strong>
          <span>of {n} points visited. A plain scan looks at all {n}.</span>
        </p>

        <div className={styles.kdControls}>
          <div>
            <span className="field-label" id="kd-t-label">T, neighbours wanted</span>
            <div className="seg" role="group" aria-labelledby="kd-t-label">
              {[1, 2, 3, 5, 8].map((option) => (
                <button key={option} type="button" aria-pressed={option === T} onClick={() => setT(option)}>
                  {option}
                </button>
              ))}
            </div>
          </div>
          <label>
            <span className="field-label">Points</span>
            <select className="select" value={n} onChange={(e) => setPoints(scatter(Number(e.target.value), Math.random))}>
              {COUNTS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <div className={styles.kdButtons}>
            <button type="button" className="btn btn-primary" onClick={() => setQuery([0.05 + Math.random() * 0.9, 0.05 + Math.random() * 0.9])}>
              Move the query
            </button>
            <button type="button" className="btn btn-quiet" aria-pressed={showLines} onClick={() => setShowLines(!showLines)}>
              {showLines ? "Hide the splits" : "Show the splits"}
            </button>
          </div>
        </div>

        <p className="muted">
          Click the picture to place the query yourself. The dashed circle passes through the T-th nearest
          point found. A grey region was skipped because its splitting line lies outside that circle, so
          nothing in it can be closer.
        </p>
      </div>
    </div>
  );
}
