export function formatInt(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Milliseconds with a sensible number of digits: 0.42, 3.8, 41, 1,204. */
export function formatMs(ms: number): string {
  if (ms < 1) return ms.toFixed(2);
  if (ms < 10) return ms.toFixed(1);
  return formatInt(ms);
}

/** A fraction as a percentage: 0.00021 becomes "0.021%". */
export function formatPercent(fraction: number): string {
  const p = fraction * 100;
  if (p === 0) return "0%";
  if (p < 0.1) return `${p.toFixed(3)}%`;
  if (p < 1) return `${p.toFixed(2)}%`;
  if (p < 10) return `${p.toFixed(1)}%`;
  return `${Math.round(p)}%`;
}

/** A speedup factor: 1.4, 37, 1,250. */
export function formatTimes(x: number): string {
  if (!Number.isFinite(x)) return "";
  if (x < 10) return x.toFixed(1);
  return formatInt(x);
}

export function formatThousands(n: number): string {
  return n >= 1000 ? `${n / 1000}k` : String(n);
}
