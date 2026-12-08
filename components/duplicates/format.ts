const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** 1861485 becomes "1,861,485". */
export function count(n: number): string {
  return whole.format(n);
}

/** Two songs with exactly the same coordinates. */
export function isIdentical(distance: number): boolean {
  return distance < 1e-9;
}

/** Similarity in [0, 1] as a percentage. Only exact matches print as 100%. */
export function percent(similarity: number, distance: number): string {
  if (isIdentical(distance)) return "100%";
  const value = Math.min(99.99, similarity * 100);
  return `${value.toFixed(2)}%`;
}

export function milliseconds(ms: number): string {
  if (ms < 10) return `${ms.toFixed(1)} ms`;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

/** "271 times" or "3.4 times", for ratios in running text. */
export function times(ratio: number): string {
  if (!Number.isFinite(ratio)) return "many times";
  return ratio >= 20 ? `${count(Math.round(ratio))} times` : `${ratio.toFixed(1)} times`;
}
