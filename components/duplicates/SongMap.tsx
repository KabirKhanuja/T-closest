"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { FEATURES, featureIndex, type FeatureKey } from "@/lib/features";
import type { CloudResponse, SongPair } from "@/lib/types";

import { count, isIdentical } from "./format";
import styles from "./SongMap.module.css";

interface Hit {
  x: number;
  y: number;
  name: string;
  artists: string;
  /** Index into `pairs` when the point belongs to a found pair. */
  pair: number;
}

interface Tip {
  left: number;
  top: number;
  name: string;
  artists: string;
  inPair: boolean;
  flip: boolean;
}

const INK = "#1d1d1f";
const MUTED = "#6e6e73";
const HAIR = "#e8e8ed";
const LINE = "#d2d2d7";
const LINK = "#0066cc";

export default function SongMap({
  headingId,
  cloud,
  cloudError,
  pairs,
  usedKeys,
  activePair,
}: {
  headingId: string;
  cloud: CloudResponse | null;
  cloudError: string | null;
  pairs: SongPair[];
  usedKeys: FeatureKey[];
  activePair: number | null;
}) {
  const [xKey, setXKey] = useState<FeatureKey>("tempo");
  const [yKey, setYKey] = useState<FeatureKey>("energy");
  const [tip, setTip] = useState<Tip | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitsRef = useRef<Hit[]>([]);

  const xi = featureIndex(xKey);
  const yi = featureIndex(yKey);
  const xInfo = FEATURES[xi];
  const yInfo = FEATURES[yi];

  // Keep the canvas as wide as its frame.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      const h = Math.round(Math.max(300, Math.min(600, w * (w < 560 ? 0.95 : 0.6))));
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const { w, h } = size;
    if (!canvas || w === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const narrow = w < 560;
    const left = narrow ? 40 : 58;
    const right = 12;
    const top = 12;
    const bottom = narrow ? 44 : 50;
    const pw = w - left - right;
    const ph = h - top - bottom;
    const px = (v: number) => left + v * pw;
    const py = (v: number) => top + (1 - v) * ph;

    // Grid and frame.
    ctx.lineWidth = 1;
    ctx.strokeStyle = HAIR;
    ctx.beginPath();
    for (const g of [0.25, 0.5, 0.75]) {
      ctx.moveTo(Math.round(px(g)) + 0.5, top);
      ctx.lineTo(Math.round(px(g)) + 0.5, top + ph);
      ctx.moveTo(left, Math.round(py(g)) + 0.5);
      ctx.lineTo(left + pw, Math.round(py(g)) + 0.5);
    }
    ctx.stroke();
    ctx.strokeStyle = LINE;
    ctx.strokeRect(left + 0.5, top + 0.5, pw - 1, ph - 1);

    // Axis text.
    const font = (px: number, weight = 400) =>
      `${weight} ${px}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif`;
    ctx.textBaseline = "alphabetic";

    ctx.font = font(12);
    ctx.fillStyle = MUTED;
    ctx.textAlign = "left";
    ctx.fillText(xInfo.low, left, h - bottom + 20);
    ctx.textAlign = "right";
    ctx.fillText(xInfo.high, left + pw, h - bottom + 20);
    ctx.font = font(13, 600);
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.fillText(xInfo.label, left + pw / 2, h - bottom + (narrow ? 38 : 40));

    ctx.save();
    ctx.translate(narrow ? 13 : 16, 0);
    ctx.rotate(-Math.PI / 2);
    ctx.font = font(13, 600);
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.fillText(yInfo.label, -(top + ph / 2), 0);
    ctx.font = font(12);
    ctx.fillStyle = MUTED;
    ctx.textAlign = "left";
    ctx.fillText(yInfo.low, -(top + ph), narrow ? 16 : 22);
    ctx.textAlign = "right";
    ctx.fillText(yInfo.high, -top, narrow ? 16 : 22);
    ctx.restore();

    const hits: Hit[] = [];

    // Every song in the cloud, as a small grey dot.
    if (cloud) {
      ctx.fillStyle = "rgba(29, 29, 31, 0.26)";
      const r = cloud.points.length > 2500 ? 1.3 : 1.6;
      for (const p of cloud.points) {
        const x = px(p.norm[xi]);
        const y = py(p.norm[yi]);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        hits.push({ x, y, name: p.name, artists: p.artists, pair: -1 });
      }
    }

    // The found pairs on top: two rings joined by a line.
    const drawPair = (pair: SongPair, index: number, active: boolean) => {
      const ax = px(pair.a.norm[xi]), ay = py(pair.a.norm[yi]);
      const bx = px(pair.b.norm[xi]), by = py(pair.b.norm[yi]);
      const color = active ? INK : LINK;
      ctx.strokeStyle = color;
      ctx.lineWidth = active ? 2.5 : 1.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      for (const [x, y] of [[ax, ay], [bx, by]] as const) {
        ctx.beginPath();
        ctx.arc(x, y, active ? 5.5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.stroke();
      }
      hits.push({ x: ax, y: ay, name: pair.a.name, artists: pair.a.artists, pair: index });
      hits.push({ x: bx, y: by, name: pair.b.name, artists: pair.b.artists, pair: index });
    };
    pairs.forEach((pair, i) => { if (i !== activePair) drawPair(pair, i, false); });
    if (activePair !== null && pairs[activePair]) drawPair(pairs[activePair], activePair, true);

    hitsRef.current = hits;
  }, [size, cloud, pairs, activePair, xi, yi, xInfo, yInfo]);

  const pick = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const mx = clientX - rect.left;
      const my = clientY - rect.top;
      let best: Hit | null = null;
      let bestScore = Infinity;
      for (const hit of hitsRef.current) {
        const d = Math.hypot(hit.x - mx, hit.y - my);
        const reach = hit.pair >= 0 ? 14 : 9;
        if (d > reach) continue;
        // Points of a found pair win over the grey dots underneath them.
        const score = hit.pair >= 0 ? d - 6 : d;
        if (score < bestScore) { best = hit; bestScore = score; }
      }
      if (!best) { setTip(null); return; }
      setTip({
        left: best.x,
        top: best.y,
        name: best.name,
        artists: best.artists,
        inPair: best.pair >= 0,
        flip: best.x > rect.width * 0.6,
      });
    },
    [],
  );

  const identicalPairs = pairs.filter((p) => isIdentical(p.distance)).length;
  const bothUsed = usedKeys.includes(xKey) && usedKeys.includes(yKey);
  const offAxes = [xKey, yKey].filter((k) => !usedKeys.includes(k)).map((k) => FEATURES[featureIndex(k)].label);

  return (
    <div className={styles.grid}>
      <div className={styles.side}>
        <h2 id={headingId}>Two of the K dimensions, drawn.</h2>
        <p className={styles.text}>
          A screen has two axes, so the map can show only two features at a time. Every grey dot is a song.
          Each blue line joins one of the pairs found above.
        </p>

        <div className={styles.selects}>
          <div>
            <label className="field-label" htmlFor="map-x">Across</label>
            <select
              id="map-x"
              className={`select ${styles.select}`}
              value={xKey}
              onChange={(e) => { setXKey(e.target.value as FeatureKey); setTip(null); }}
            >
              {FEATURES.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="map-y">Up</label>
            <select
              id="map-y"
              className={`select ${styles.select}`}
              value={yKey}
              onChange={(e) => { setYKey(e.target.value as FeatureKey); setTip(null); }}
            >
              {FEATURES.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
            </select>
          </div>
        </div>

        {pairs.length > 0 && (
          <p className={styles.note}>
            {identicalPairs > 0 &&
              `${identicalPairs === pairs.length ? "All" : count(identicalPairs)} of the ${count(pairs.length)} pairs ${
                identicalPairs === 1 ? "is an exact duplicate" : "are exact duplicates"
              }. Their two rings sit on the same spot, so the line between them has no length. `}
            {bothUsed
              ? "Both axes are among the features in use, so every line is short. Dropping dimensions can only shrink a distance. Plenty of grey dots sit just as close together here, yet they are not pairs: they differ on features this picture leaves out."
              : `${offAxes.join(" and ")} ${offAxes.length === 1 ? "is" : "are"} switched off in the search above, so the search never looked at ${offAxes.length === 1 ? "it" : "them"}. Lines can stretch along ${offAxes.length === 1 ? "that axis" : "those axes"}: two songs can be a close pair and still sit far apart here.`}
          </p>
        )}
      </div>

      <div>
        <div
          className={styles.frame}
          ref={frameRef}
          style={{ height: size.h || undefined }}
          onPointerMove={(e) => pick(e.clientX, e.clientY)}
          onPointerDown={(e) => pick(e.clientX, e.clientY)}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") setTip(null); }}
        >
          <canvas
            ref={canvasRef}
            className={styles.canvas}
            style={{ width: size.w || "100%", height: size.h || undefined }}
            role="img"
            aria-label={`Scatter plot of songs. ${xInfo.label} across, ${yInfo.label} up. The found pairs are joined by lines. The list above gives the same pairs as text.`}
          />
          {tip && (
            <div
              className={styles.tip}
              data-flip={tip.flip}
              style={{ left: tip.left, top: tip.top }}
              role="status"
            >
              <span className={styles.tipName}>{tip.name}</span>
              <span className={styles.tipArtists}>{tip.artists}</span>
              {tip.inPair && <span className={styles.tipPair}>Part of a found pair</span>}
            </div>
          )}
          {!cloud && !cloudError && <p className={styles.loading}>Loading songs</p>}
        </div>

        {cloudError && <p className={styles.error}>The background songs did not load: {cloudError}</p>}

        <ul className={styles.legend}>
          <li><span className={styles.keyDot} aria-hidden="true" />
            {cloud
              ? cloud.points.length < cloud.n
                ? `A song. An even sample of ${count(cloud.points.length)} out of ${count(cloud.n)} is drawn.`
                : `A song. All ${count(cloud.n)} are drawn.`
              : "A song"}
          </li>
          <li><span className={styles.keyPair} aria-hidden="true" />A found pair</li>
          <li><span className={styles.keyActive} aria-hidden="true" />The pair you opened in the list</li>
        </ul>
        <p className={styles.hint}>Point at a dot, or tap it, to see which song it is. Both axes are scaled from 0 to 1.</p>
      </div>
    </div>
  );
}
