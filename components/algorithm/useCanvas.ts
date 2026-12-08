"use client";

import { useCallback, useEffect, useRef } from "react";

export type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

/**
 * Keeps a canvas sharp on high density screens and repaints it after every
 * render and every resize. `draw` receives CSS pixel dimensions.
 */
export function useCanvas(draw: Draw) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const drawRef = useRef<Draw>(draw);

  const paint = useCallback(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    drawRef.current(ctx, rect.width, rect.height);
  }, []);

  useEffect(() => {
    drawRef.current = draw;
    paint();
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => paint());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [paint]);

  return ref;
}
