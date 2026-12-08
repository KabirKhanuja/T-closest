"use client";

import { useState } from "react";

import styles from "./algo.module.css";
import { seeded } from "./random";

/**
 * A strip in units of t. x runs from -1 to 1 (the cut is x = 0), y from 0 up.
 * Points on the same side of the cut are at least t apart, as the recursion
 * guarantees. Selecting a point shows the t by 2t rectangle above it.
 */
interface StripPoint {
  x: number;
  y: number;
}

const HEIGHT = 5.2;

function buildStrip(): StripPoint[] {
  const rand = seeded(77);
  // A hand-placed busy corner first, then random points wherever they fit.
  const left: StripPoint[] = [{ x: -0.99, y: 2.0 }, { x: -0.01, y: 2.3 }];
  const right: StripPoint[] = [{ x: 0.03, y: 2.12 }, { x: 0.99, y: 2.45 }];
  for (let attempt = 0; attempt < 900; attempt++) {
    const p = { x: rand() * 2 - 1, y: 0.15 + rand() * (HEIGHT - 0.3) };
    const side = p.x < 0 ? left : right;
    if (Math.abs(p.x) < 0.04) continue;
    if (side.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= 1.03)) side.push(p);
  }
  return [...left, ...right].sort((a, b) => a.y - b.y);
}

const POINTS = buildStrip();

/** Start on the point with the most partners, so the rectangle is busy. */
const BUSIEST = POINTS.reduce((best, p, i) => {
  const count = (k: number) => POINTS.filter((q, j) => j !== k && q.y >= POINTS[k].y && q.y - POINTS[k].y < 1).length;
  return count(i) > count(best) ? i : best;
}, 0);

// Drawing scale: one t is U pixels.
const U = 86;
const MARGIN_X = 54;
const MARGIN_TOP = 18;
const MARGIN_BOTTOM = 30;
const VIEW_W = 2 * U + 2 * MARGIN_X;
const VIEW_H = HEIGHT * U + MARGIN_TOP + MARGIN_BOTTOM;

const px = (x: number) => MARGIN_X + (x + 1) * U;
const py = (y: number) => MARGIN_TOP + (HEIGHT - y) * U;

export default function StripProof() {
  const [selected, setSelected] = useState(BUSIEST);
  const p = POINTS[selected];
  const inside = POINTS.map((q, i) => i !== selected && q.y >= p.y && q.y - p.y < 1);
  const compared = inside.filter(Boolean).length;
  const top = Math.min(HEIGHT, p.y + 1);

  return (
    <div className={styles.proofLayout}>
      <svg
        className={styles.proofSvg}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="group"
        aria-label="A strip of width 2t with points. Select a point to see the rectangle of points it is compared with."
      >
        {/* strip */}
        <rect x={px(-1)} y={py(HEIGHT)} width={2 * U} height={HEIGHT * U} fill="#f5f5f7" />
        <line x1={px(-1)} y1={py(HEIGHT)} x2={px(-1)} y2={py(0)} stroke="#d2d2d7" />
        <line x1={px(1)} y1={py(HEIGHT)} x2={px(1)} y2={py(0)} stroke="#d2d2d7" />

        {/* the t by 2t rectangle above the selected point, in eight cells */}
        <rect x={px(-1)} y={py(top)} width={2 * U} height={(top - p.y) * U} fill="#fff4d6" stroke="#b88700" strokeWidth={1.5} />
        {[-0.5, 0, 0.5].map((x) => (
          <line key={x} x1={px(x)} y1={py(top)} x2={px(x)} y2={py(p.y)} stroke="#1d1d1f" strokeWidth={x === 0 ? 0 : 0.75} strokeDasharray="3 4" />
        ))}
        {p.y + 0.5 < HEIGHT && (
          <line x1={px(-1)} y1={py(p.y + 0.5)} x2={px(1)} y2={py(p.y + 0.5)} stroke="#1d1d1f" strokeWidth={0.75} strokeDasharray="3 4" />
        )}

        {/* the cut */}
        <line x1={px(0)} y1={py(HEIGHT)} x2={px(0)} y2={py(0)} stroke="#1d1d1f" strokeWidth={1.5} strokeDasharray="6 6" />

        {/* dimension marks */}
        <g className={styles.proofMark}>
          <line x1={px(-1)} y1={py(0) + 14} x2={px(0)} y2={py(0) + 14} />
          <line x1={px(0)} y1={py(0) + 14} x2={px(1)} y2={py(0) + 14} />
          {[-1, 0, 1].map((x) => (
            <line key={x} x1={px(x)} y1={py(0) + 9} x2={px(x)} y2={py(0) + 19} />
          ))}
          <text x={px(-0.5)} y={py(0) + 28} textAnchor="middle">t</text>
          <text x={px(0.5)} y={py(0) + 28} textAnchor="middle">t</text>
          <line x1={px(1) + 16} y1={py(top)} x2={px(1) + 16} y2={py(p.y)} />
          <line x1={px(1) + 11} y1={py(top)} x2={px(1) + 21} y2={py(top)} />
          <line x1={px(1) + 11} y1={py(p.y)} x2={px(1) + 21} y2={py(p.y)} />
          <text x={px(1) + 26} y={py((top + p.y) / 2) + 4}>t</text>
        </g>

        {/* points */}
        {POINTS.map((q, i) => {
          const isSelected = i === selected;
          return (
            <circle
              key={i}
              className={styles.proofPoint}
              cx={px(q.x)}
              cy={py(q.y)}
              r={isSelected ? 7 : 5.5}
              fill={isSelected ? "#0066cc" : inside[i] ? "#d9480f" : "#a1a1a6"}
              tabIndex={0}
              role="button"
              aria-label={`Point ${i + 1} of ${POINTS.length}, counted from the bottom`}
              aria-pressed={isSelected}
              onClick={() => setSelected(i)}
              onMouseEnter={() => setSelected(i)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelected(i);
                }
              }}
            />
          );
        })}
      </svg>

      <div className={styles.proofText}>
        <p className={styles.proofCount} aria-live="polite">
          <span className="nums">{compared}</span>
          <span>
            {compared === 1 ? "comparison" : "comparisons"} for the selected point. Never more than 7.
          </span>
        </p>
        <ol className={styles.proofSteps}>
          <li>Sort the strip points by y. Take any one of them, shown in blue.</li>
          <li>A closer partner must be less than t above it, so it lies in a rectangle t tall and 2t wide.</li>
          <li>
            Cut that rectangle into eight squares of side t/2. Two points in one square would be at most
            t/√2 apart, and they would be on the same side of the cut. That cannot happen, because every
            pair on one side is already at least t apart.
          </li>
          <li>So the rectangle holds at most eight points: the selected one and seven others.</li>
        </ol>
        <p className="muted">
          Each strip point costs a constant amount of work. The whole strip costs O(n), and that is the
          O(n) in the recurrence.
        </p>
        <div className={styles.proofNav}>
          <button type="button" className="btn btn-quiet" onClick={() => setSelected((selected + POINTS.length - 1) % POINTS.length)}>
            Point below
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setSelected((selected + 1) % POINTS.length)}>
            Point above
          </button>
        </div>
      </div>
    </div>
  );
}
