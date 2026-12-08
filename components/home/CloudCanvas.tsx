"use client";

/**
 * The search, drawn. Songs are dots in a 3D box whose axes are three of the
 * selected features. After each query the component replays the real order in
 * which the k‑d tree visited songs (response.trace): each visited song lights
 * up, a line runs from the query to the song being examined, and the best T
 * seen so far stay connected. When the replay ends the camera moves in on the
 * query and its final matches.
 *
 * Plain 2D canvas with a hand-written rotation and perspective projection.
 */
import { useEffect, useRef } from "react";

import { featureIndex } from "@/lib/features";
import type { SimilarResponse } from "@/lib/types";

interface Props {
  /** Scaled nine-value coordinates of the background songs. */
  cloud: number[][] | null;
  response: SimilarResponse | null;
  /** Feature index for the x, y and z axis. -1 means the axis is unused. */
  axes: number[];
  axisLabels: string[];
  /** Change this number to replay the current response. */
  replay: number;
  /** Stay on the whole library after the replay instead of moving in. */
  wide: boolean;
  onProgress: (examined: number, done: boolean) => void;
}

const CHALK = "243, 240, 230";
const YELLOW = "240, 210, 100";
const RED = "255, 154, 133";
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const SANS = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif';
const F = 9;

interface Sim {
  yaw: number;
  pitch: number;
  zoom: number;
  cx: number;
  cy: number;
  cz: number;
  start: number;
  duration: number;
  done: boolean;
  /** Trace entries already folded into `best`. */
  processed: number;
  /** Best T trace entries so far: [trace position, squared distance]. */
  best: [number, number][];
  lastReport: number;
  lastExamined: number;
  dragging: boolean;
  lastX: number;
  lastY: number;
  idleUntil: number;
  lastFrame: number;
  visible: boolean;
}

export default function CloudCanvas(props: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  const simRef = useRef<Sim>({
    yaw: 0.6, pitch: 0.32, zoom: 1, cx: 0.5, cy: 0.5, cz: 0.5,
    start: 0, duration: 0, done: true, processed: 0, best: [],
    lastReport: 0, lastExamined: -1,
    dragging: false, lastX: 0, lastY: 0, idleUntil: 0, lastFrame: 0, visible: true,
  });

  useEffect(() => {
    propsRef.current = props;
  });

  // A new response (or the Replay button) restarts the replay.
  const { response, replay } = props;
  useEffect(() => {
    const sim = simRef.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const length = response ? response.trace.indices.length : 0;
    sim.start = performance.now();
    sim.duration = reduced || length === 0 ? 0 : 2500 + Math.min(1500, length * 3);
    sim.done = false;
    sim.processed = 0;
    sim.best = [];
    sim.lastReport = 0;
    sim.lastExamined = -1;
  }, [response, replay]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sim = simRef.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, frame = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      W = rect.width;
      H = rect.height;
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    const visibility = new IntersectionObserver((entries) => {
      sim.visible = entries[0]?.isIntersecting ?? true;
    });
    visibility.observe(canvas);

    // Projection. Results land in px, py, ps (perspective scale).
    let px = 0, py = 0, ps = 0;
    let sinY = 0, cosY = 1, sinP = 0, cosP = 1, base = 1;
    const CAMERA = 3.4;
    const project = (x: number, y: number, z: number): boolean => {
      const dx = x - sim.cx, dy = y - sim.cy, dz = z - sim.cz;
      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      const ry = dy * cosP - rz * sinP;
      const depth = (dy * sinP + rz * cosP) * sim.zoom;
      const denominator = CAMERA + depth;
      if (denominator < 0.5) return false;
      ps = CAMERA / denominator;
      px = W / 2 + rx * sim.zoom * base * ps;
      py = H / 2 - ry * sim.zoom * base * ps;
      return true;
    };

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (!sim.visible || document.hidden || W === 0) { sim.lastFrame = now; return; }

      const p = propsRef.current;
      const dt = Math.min(0.05, (now - (sim.lastFrame || now)) / 1000);
      sim.lastFrame = now;

      const res = p.response;
      const ax = p.axes;
      const coord = (values: ArrayLike<number>, offset: number, j: number) =>
        ax[j] >= 0 ? values[offset + ax[j]] : 0.5;

      // ---- replay progress ----
      const trace = res ? res.trace : null;
      const length = trace ? trace.indices.length : 0;
      const progress = sim.duration === 0 ? 1 : Math.min(1, (now - sim.start) / sim.duration);
      const reached = res ? Math.min(length, Math.floor(progress * length)) : 0;
      const finished = !res || progress >= 1;

      if (res && trace) {
        const used = res.features.map((key) => featureIndex(key));
        const queryIndex = res.query ? res.query.index : -1;
        const capacity = Math.max(1, res.results.length);
        while (sim.processed < reached) {
          const i = sim.processed++;
          if (trace.indices[i] === queryIndex) continue;
          let d = 0;
          for (const k of used) {
            const diff = trace.norm[i * F + k] - res.queryNorm[k];
            d += diff * diff;
          }
          const best = sim.best;
          if (best.length < capacity || d < best[best.length - 1][1]) {
            let at = best.length;
            while (at > 0 && best[at - 1][1] > d) at--;
            best.splice(at, 0, [i, d]);
            if (best.length > capacity) best.pop();
          }
        }

        const examined = finished ? trace.total : Math.round(progress * trace.total);
        if ((finished && !sim.done) || (examined !== sim.lastExamined && now - sim.lastReport > 60)) {
          sim.lastReport = now;
          sim.lastExamined = examined;
          p.onProgress(examined, finished);
        }
      }
      if (finished) sim.done = true;

      // ---- camera ----
      let targetZoom = 1, tx = 0.5, ty = 0.5, tz = 0.5;
      if (res && finished && !p.wide && res.results.length > 0) {
        tx = coord(res.queryNorm, 0, 0);
        ty = coord(res.queryNorm, 0, 1);
        tz = coord(res.queryNorm, 0, 2);
        let radius = 0;
        for (const match of res.results) {
          const n = match.song.norm;
          radius = Math.max(radius, Math.hypot(coord(n, 0, 0) - tx, coord(n, 0, 1) - ty, coord(n, 0, 2) - tz));
        }
        targetZoom = Math.max(1, Math.min(10, 0.3 / Math.max(radius, 0.025)));
      }
      const ease = reduced ? 1 : 1 - Math.exp(-dt * 3.2);
      sim.zoom += (targetZoom - sim.zoom) * ease;
      sim.cx += (tx - sim.cx) * ease;
      sim.cy += (ty - sim.cy) * ease;
      sim.cz += (tz - sim.cz) * ease;
      const flat = ax.includes(-1);
      if (flat) {
        // Fewer than three features: the points lie in a plane (or on a line),
        // so face it straight on instead of spinning it edge-on.
        if (!sim.dragging && now > sim.idleUntil) {
          sim.yaw = Math.atan2(Math.sin(sim.yaw), Math.cos(sim.yaw));
          sim.yaw += (0 - sim.yaw) * ease;
          sim.pitch += (0 - sim.pitch) * ease;
        }
      } else if (!reduced && !sim.dragging && now > sim.idleUntil) {
        sim.yaw += dt * 0.11;
      }

      sinY = Math.sin(sim.yaw); cosY = Math.cos(sim.yaw);
      sinP = Math.sin(sim.pitch); cosP = Math.cos(sim.pitch);
      base = Math.min(W, H) * 0.6;

      ctx.clearRect(0, 0, W, H);

      // ---- the unit box and its three labelled axes ----
      // An unused axis is pinned at 0.5, which flattens the box to a square or a line.
      const corner = (i: number): [number, number, number] => [
        ax[0] >= 0 ? i & 1 : 0.5,
        ax[1] >= 0 ? (i >> 1) & 1 : 0.5,
        ax[2] >= 0 ? (i >> 2) & 1 : 0.5,
      ];
      const unusedBits = (ax[0] < 0 ? 1 : 0) | (ax[1] < 0 ? 2 : 0) | (ax[2] < 0 ? 4 : 0);
      ctx.lineWidth = 1;
      for (let i = 0; i < 8; i++) {
        if (i & unusedBits) continue;
        for (let bit = 0; bit < 3; bit++) {
          if (i & (1 << bit) || unusedBits & (1 << bit)) continue;
          const a = corner(i), b = corner(i | (1 << bit));
          if (!project(a[0], a[1], a[2])) continue;
          const x0 = px, y0 = py;
          if (!project(b[0], b[1], b[2])) continue;
          const isAxis = i === 0 && ax[bit] >= 0;
          ctx.strokeStyle = `rgba(${CHALK}, ${isAxis ? 0.55 : 0.13})`;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(px, py); ctx.stroke();
        }
      }
      ctx.font = `12px ${SANS}`;
      ctx.textBaseline = "middle";
      for (let j = 0; j < 3; j++) {
        if (ax[j] < 0) continue;
        const end = corner(0);
        end[j] = 1.07;
        if (!project(end[0], end[1], end[2])) continue;
        if (px < -40 || px > W + 40 || py < -20 || py > H + 20) continue;
        ctx.fillStyle = `rgba(${CHALK}, 0.75)`;
        ctx.textAlign = px > W / 2 ? "left" : "right";
        const label = p.axisLabels[j] ?? "";
        const half = ctx.measureText(label).width + 4;
        const lx = ctx.textAlign === "left" ? Math.min(px + 6, W - half) : Math.max(px - 6, half);
        ctx.fillText(label, lx, Math.max(10, Math.min(H - 10, py)));
      }

      // ---- background songs ----
      const dotScale = Math.sqrt(sim.zoom);
      if (p.cloud) {
        for (const n of p.cloud) {
          if (!project(coord(n, 0, 0), coord(n, 0, 1), coord(n, 0, 2))) continue;
          if (px < -4 || px > W + 4 || py < -4 || py > H + 4) continue;
          const alpha = Math.max(0.08, Math.min(0.42, 0.26 * ps * ps));
          ctx.fillStyle = `rgba(${CHALK}, ${alpha})`;
          const r = 1.15 * ps * dotScale;
          if (r < 1.4) {
            ctx.fillRect(px - r, py - r, r * 2, r * 2);
          } else {
            ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
          }
        }
      }

      if (!res || !trace) return;

      const qx3 = coord(res.queryNorm, 0, 0), qy3 = coord(res.queryNorm, 0, 1), qz3 = coord(res.queryNorm, 0, 2);
      const queryVisible = project(qx3, qy3, qz3);
      const qx = px, qy = py;

      // ---- songs the tree has visited so far ----
      ctx.fillStyle = `rgba(${CHALK}, ${finished ? 0.55 : 0.9})`;
      for (let i = 0; i < reached; i++) {
        if (!project(coord(trace.norm, i * F, 0), coord(trace.norm, i * F, 1), coord(trace.norm, i * F, 2))) continue;
        const r = 1.9 * ps * dotScale;
        ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      }

      if (!finished && queryVisible) {
        // Best T so far stay connected to the query.
        ctx.lineWidth = 1;
        for (const [i] of sim.best) {
          if (!project(coord(trace.norm, i * F, 0), coord(trace.norm, i * F, 1), coord(trace.norm, i * F, 2))) continue;
          ctx.strokeStyle = `rgba(${YELLOW}, 0.7)`;
          ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(px, py); ctx.stroke();
          ctx.fillStyle = `rgb(${YELLOW})`;
          ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
        }
        // The song being examined right now.
        if (reached < length &&
            project(coord(trace.norm, reached * F, 0), coord(trace.norm, reached * F, 1), coord(trace.norm, reached * F, 2))) {
          ctx.strokeStyle = `rgba(${CHALK}, 0.85)`;
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(px, py); ctx.stroke();
          ctx.fillStyle = `rgb(${CHALK})`;
          ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2); ctx.fill();
        }
      }

      if (finished) {
        // Final matches, joined to the query and labelled with their rank.
        const placed: [number, number, number, number][] = [];
        const marks: { x: number; y: number; rank: number; name: string }[] = [];
        ctx.lineWidth = 1.5;
        res.results.forEach((match, i) => {
          const n = match.song.norm;
          if (!project(coord(n, 0, 0), coord(n, 0, 1), coord(n, 0, 2))) return;
          if (queryVisible) {
            ctx.strokeStyle = `rgba(${YELLOW}, 0.85)`;
            ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(px, py); ctx.stroke();
          }
          marks.push({ x: px, y: py, rank: i + 1, name: match.song.name });
        });
        for (const mark of marks) {
          ctx.fillStyle = `rgb(${YELLOW})`;
          ctx.beginPath(); ctx.arc(mark.x, mark.y, 4.5, 0, Math.PI * 2); ctx.fill();
        }
        // Labels, skipping any that would sit on top of one already drawn.
        const showNames = sim.zoom > 1.6 && W > 420;
        ctx.textAlign = "left";
        for (const mark of marks) {
          const title = mark.name.length > 26 ? `${mark.name.slice(0, 25)}…` : mark.name;
          const text = showNames ? `${mark.rank}  ${title}` : String(mark.rank);
          ctx.font = `600 12px ${MONO}`;
          const width = ctx.measureText(text).width;
          let lx = mark.x + 9;
          if (lx + width > W - 6) lx = mark.x - 9 - width;
          const box: [number, number, number, number] = [lx - 2, mark.y - 9, width + 4, 18];
          const overlaps = placed.some((b) => box[0] < b[0] + b[2] && b[0] < box[0] + box[2] && box[1] < b[1] + b[3] && b[1] < box[1] + box[3]);
          if (overlaps) continue;
          placed.push(box);
          ctx.fillStyle = `rgb(${YELLOW})`;
          ctx.fillText(text, lx, mark.y);
        }
      }

      // ---- the query point ----
      if (queryVisible) {
        ctx.fillStyle = `rgb(${RED})`;
        ctx.beginPath(); ctx.arc(qx, qy, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgba(${RED}, 0.55)`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(qx, qy, 10, 0, Math.PI * 2); ctx.stroke();
      }
    };
    frame = requestAnimationFrame(draw);

    // ---- drag and keyboard rotation ----
    const down = (e: PointerEvent) => {
      sim.dragging = true;
      sim.lastX = e.clientX;
      sim.lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!sim.dragging) return;
      sim.yaw += (e.clientX - sim.lastX) * 0.008;
      sim.pitch = Math.max(-1.2, Math.min(1.2, sim.pitch + (e.clientY - sim.lastY) * 0.006));
      sim.lastX = e.clientX;
      sim.lastY = e.clientY;
    };
    const up = () => {
      sim.dragging = false;
      sim.idleUntil = performance.now() + 2500;
    };
    const key = (e: KeyboardEvent) => {
      const step = 0.12;
      if (e.key === "ArrowLeft") sim.yaw -= step;
      else if (e.key === "ArrowRight") sim.yaw += step;
      else if (e.key === "ArrowUp") sim.pitch = Math.min(1.2, sim.pitch + step);
      else if (e.key === "ArrowDown") sim.pitch = Math.max(-1.2, sim.pitch - step);
      else return;
      e.preventDefault();
      sim.idleUntil = performance.now() + 2500;
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("keydown", key);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibility.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("keydown", key);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      tabIndex={0}
      role="img"
      aria-label="Songs drawn as points in three dimensions. The search lights up each song the k‑d tree examines and ends with the closest matches joined to the query. Drag or use the arrow keys to rotate."
      style={{ width: "100%", height: "100%", touchAction: "pan-y", cursor: "grab", outlineOffset: -2 }}
    />
  );
}
