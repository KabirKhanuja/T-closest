"use client";

import { useEffect, useRef, useState } from "react";

import styles from "./LineChart.module.css";

export interface ChartSeries {
  name: string;
  /** Any CSS colour, for example "var(--ink)". */
  color: string;
  /** Draw as a flat dashed reference line. */
  reference?: boolean;
  points: { x: number; y: number }[];
}

interface Props {
  series: ChartSeries[];
  /** Where to put ticks on the x axis. Also sets its range. */
  xTicks: readonly number[];
  /** Start the x axis at zero instead of at the first tick. */
  xFromZero?: boolean;
  xLabel: string;
  yLabel: string;
  xFormat?: (x: number) => string;
  yFormat?: (y: number) => string;
  log?: boolean;
  /** Text shown inside the frame while there is nothing to plot yet. */
  emptyText: string;
  /** Sentence describing the chart for screen readers. */
  description: string;
}

const HEIGHT = 320;

function niceStep(span: number, target: number): number {
  const raw = span / target;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const unit = raw / power;
  const nice = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10;
  return nice * power;
}

function trimNumber(value: number): string {
  if (value === 0) return "0";
  if (Math.abs(value) >= 1000) return Math.round(value).toLocaleString("en-US");
  return String(Number(value.toPrecision(3)));
}

export default function LineChart({
  series,
  xTicks,
  xFromZero = false,
  xLabel,
  yLabel,
  xFormat = trimNumber,
  yFormat = trimNumber,
  log = false,
  emptyText,
  description,
}: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const node = holder.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      setWidth(Math.round(entries[0].contentRect.width));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const narrow = width < 460;
  const margin = { top: 30, right: narrow ? 14 : 132, bottom: 46, left: 58 };
  const plotW = Math.max(10, width - margin.left - margin.right);
  const plotH = HEIGHT - margin.top - margin.bottom;

  const values = series.flatMap((s) => s.points.map((p) => p.y)).filter((y) => Number.isFinite(y));
  const hasData = series.some((s) => !s.reference && s.points.length > 0);

  // y scale
  const yTicks: number[] = [];
  let sy: (y: number) => number = () => margin.top + plotH;
  if (hasData) {
    if (log) {
      const positive = values.filter((v) => v > 0);
      const lo = Math.floor(Math.log10(Math.min(...positive)));
      let hi = Math.ceil(Math.log10(Math.max(...positive)));
      if (hi === lo) hi = lo + 1;
      for (let e = lo; e <= hi; e++) yTicks.push(Math.pow(10, e));
      const floor = Math.pow(10, lo);
      sy = (y) => margin.top + plotH - ((Math.log10(Math.max(y, floor)) - lo) / (hi - lo)) * plotH;
    } else {
      const max = Math.max(...values, 1e-9);
      const step = niceStep(max, 5);
      const top = Math.ceil(max / step - 1e-9) * step;
      for (let v = 0; v <= top + step / 2; v += step) yTicks.push(v);
      sy = (y) => margin.top + plotH - (y / top) * plotH;
    }
  }

  // x scale
  const x0 = xFromZero ? 0 : xTicks[0];
  const x1 = xTicks[xTicks.length - 1];
  const sx = (x: number) => margin.left + ((x - x0) / (x1 - x0)) * plotW;

  // Drop x tick labels that would collide with the previous one.
  const xTickLabels: { tick: number; text: string }[] = [];
  let lastLabelEnd = -Infinity;
  for (const tick of xTicks) {
    const text = xFormat(tick);
    const half = (text.length * 7) / 2 + 3;
    const centre = sx(tick);
    if (centre - half < lastLabelEnd) {
      xTickLabels.push({ tick, text: "" });
    } else {
      lastLabelEnd = centre + half;
      xTickLabels.push({ tick, text });
    }
  }

  // Labels at the line ends, pushed apart when they would overlap.
  const drawn = series.filter((s) => s.points.length > 0);
  const labels = drawn
    .map((s) => {
      const last = s.points[s.points.length - 1];
      return { name: s.name, color: s.color, x: sx(last.x), y: sy(last.y) };
    })
    .sort((a, b) => a.y - b.y);
  const GAP = 16;
  if (narrow) {
    // No room beside the plot: write each name just above its line end, or
    // just below it when the line above ends too close.
    for (let i = 0; i < labels.length; i++) {
      const crowded = i > 0 && labels[i].y - labels[i - 1].y < 34;
      labels[i].y += crowded ? 20 : -10;
    }
  }
  for (let i = 1; i < labels.length; i++) {
    if (labels[i].y - labels[i - 1].y < GAP) labels[i].y = labels[i - 1].y + GAP;
  }
  const overflow = labels.length ? labels[labels.length - 1].y - (margin.top + plotH - 6) : 0;
  if (overflow > 0) {
    for (let i = labels.length - 1; i >= 0; i--) {
      const limit = i === labels.length - 1 ? margin.top + plotH - 6 : labels[i + 1].y - GAP;
      if (labels[i].y > limit) labels[i].y = limit;
    }
  }

  return (
    <div ref={holder} className={styles.holder} style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img" aria-label={description} className={styles.svg}>
          {/* grid and y ticks */}
          {yTicks.map((tick) => (
            <g key={tick}>
              <line
                x1={margin.left}
                x2={margin.left + plotW}
                y1={sy(tick)}
                y2={sy(tick)}
                className={tick === 0 ? styles.axis : styles.grid}
              />
              <text x={margin.left - 10} y={sy(tick)} dy="0.32em" textAnchor="end" className={styles.tick}>
                {yFormat(tick)}
              </text>
            </g>
          ))}

          {/* x axis */}
          <line
            x1={margin.left}
            x2={margin.left + plotW}
            y1={margin.top + plotH}
            y2={margin.top + plotH}
            className={styles.axis}
          />
          {xTickLabels.map(({ tick, text }) => (
            <g key={tick}>
              <line x1={sx(tick)} x2={sx(tick)} y1={margin.top + plotH} y2={margin.top + plotH + 5} className={styles.axis} />
              {text && (
                <text x={sx(tick)} y={margin.top + plotH + 20} textAnchor="middle" className={styles.tick}>
                  {text}
                </text>
              )}
            </g>
          ))}

          {/* axis titles */}
          <text x={margin.left + plotW / 2} y={HEIGHT - 6} textAnchor="middle" className={styles.title}>
            {xLabel}
          </text>
          <text x={margin.left - 48} y={14} textAnchor="start" className={styles.title}>
            {yLabel}
          </text>

          {!hasData && (
            <text x={margin.left + plotW / 2} y={margin.top + plotH / 2} textAnchor="middle" className={styles.empty}>
              {emptyText}
            </text>
          )}

          {/* series */}
          {hasData &&
            drawn.map((s) => (
              <g key={s.name}>
                <polyline
                  points={s.points.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ")}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={s.reference ? 1.5 : 2}
                  strokeDasharray={s.reference ? "5 5" : undefined}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {!s.reference &&
                  s.points.map((p) => (
                    <circle key={p.x} cx={sx(p.x)} cy={sy(p.y)} r={3.5} fill="var(--chart-bg, var(--paper))" stroke={s.color} strokeWidth={2}>
                      <title>{`${s.name}, ${xLabel} ${xFormat(p.x)}: ${yFormat(p.y)}`}</title>
                    </circle>
                  ))}
              </g>
            ))}

          {hasData &&
            labels.map((label) => (
              <text
                key={label.name}
                x={narrow ? margin.left + plotW : label.x + 10}
                y={label.y}
                dy={narrow ? 0 : "0.32em"}
                textAnchor={narrow ? "end" : "start"}
                fill={label.color}
                className={styles.label}
              >
                {label.name}
              </text>
            ))}
        </svg>
      )}
    </div>
  );
}
