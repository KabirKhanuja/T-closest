/** Small seeded generator, so the first render is the same on server and client. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface XY {
  x: number;
  y: number;
}

/** n points inside the unit square, kept a little away from the edges. */
export function scatter(n: number, rand: () => number): XY[] {
  const out: XY[] = [];
  for (let i = 0; i < n; i++) {
    out.push({ x: 0.04 + rand() * 0.92, y: 0.06 + rand() * 0.88 });
  }
  return out;
}
