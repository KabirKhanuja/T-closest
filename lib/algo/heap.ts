/**
 * Bounded max-heap: remembers the T smallest distances offered so far.
 *
 * The root holds the LARGEST of those T. So `bound()` is the distance a new
 * candidate must beat to be kept. In the professor's 2D algorithm this value
 * is called t (the strip half-width). With T = 1 it is exactly that t.
 *
 * All distances stored here are squared Euclidean distances.
 */
export interface HeapEntry {
  a: number;
  b: number;
  dist: number; // real (not squared) distance
}

export class BoundedHeap {
  private d: number[] = [];
  private a: number[] = [];
  private b: number[] = [];

  constructor(public readonly capacity: number) {}

  get size(): number {
    return this.d.length;
  }

  /** Squared distance a candidate has to beat. Infinity until the heap is full. */
  bound(): number {
    return this.d.length < this.capacity ? Infinity : this.d[0];
  }

  private swap(i: number, j: number): void {
    const { d, a, b } = this;
    let t = d[i]; d[i] = d[j]; d[j] = t;
    t = a[i]; a[i] = a[j]; a[j] = t;
    t = b[i]; b[i] = b[j]; b[j] = t;
  }

  /** Offer a candidate. Returns true if it was kept. O(log T). */
  offer(dist2: number, a: number, b: number): boolean {
    const d = this.d;
    if (this.capacity <= 0) return false;

    if (d.length < this.capacity) {
      d.push(dist2); this.a.push(a); this.b.push(b);
      let i = d.length - 1;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (d[parent] >= d[i]) break;
        this.swap(parent, i);
        i = parent;
      }
      return true;
    }

    if (dist2 >= d[0]) return false;

    d[0] = dist2; this.a[0] = a; this.b[0] = b;
    const size = d.length;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1, r = l + 1;
      let largest = i;
      if (l < size && d[l] > d[largest]) largest = l;
      if (r < size && d[r] > d[largest]) largest = r;
      if (largest === i) break;
      this.swap(largest, i);
      i = largest;
    }
    return true;
  }

  /** Kept entries in ascending order of distance, with real distances. */
  sorted(): HeapEntry[] {
    const out: HeapEntry[] = [];
    for (let i = 0; i < this.d.length; i++) {
      out.push({ a: this.a[i], b: this.b[i], dist: Math.sqrt(this.d[i]) });
    }
    out.sort((p, q) => p.dist - q.dist || p.a - q.a || p.b - q.b);
    return out;
  }
}
