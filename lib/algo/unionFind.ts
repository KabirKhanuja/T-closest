/**
 * Union-find (disjoint set union) with path compression and union by size.
 * Used to turn a list of matching pairs into groups: if A matches B and
 * B matches C, all three end up in one group.
 */
export class UnionFind {
  private parent: Int32Array;
  private sizes: Int32Array;

  constructor(n: number) {
    this.parent = new Int32Array(n);
    this.sizes = new Int32Array(n).fill(1);
    for (let i = 0; i < n; i++) this.parent[i] = i;
  }

  find(x: number): number {
    let root = x;
    while (this.parent[root] !== root) root = this.parent[root];
    while (this.parent[x] !== root) {
      const next = this.parent[x];
      this.parent[x] = root;
      x = next;
    }
    return root;
  }

  /** Returns true if the two elements were in different sets. */
  union(a: number, b: number): boolean {
    let ra = this.find(a);
    let rb = this.find(b);
    if (ra === rb) return false;
    if (this.sizes[ra] < this.sizes[rb]) [ra, rb] = [rb, ra];
    this.parent[rb] = ra;
    this.sizes[ra] += this.sizes[rb];
    return true;
  }
}

/**
 * Group the endpoints of the given pairs into connected components.
 * Labels can be any numbers (for example song indices).
 * Returns groups of two or more, largest first.
 */
export function groupPairs(pairs: ReadonlyArray<readonly [number, number]>): number[][] {
  const slot = new Map<number, number>();
  const labels: number[] = [];
  const slotOf = (label: number): number => {
    let s = slot.get(label);
    if (s === undefined) {
      s = labels.length;
      slot.set(label, s);
      labels.push(label);
    }
    return s;
  };

  const edges = pairs.map(([a, b]) => [slotOf(a), slotOf(b)] as const);
  const uf = new UnionFind(labels.length);
  for (const [a, b] of edges) uf.union(a, b);

  const groups = new Map<number, number[]>();
  for (let s = 0; s < labels.length; s++) {
    const root = uf.find(s);
    const members = groups.get(root);
    if (members) members.push(labels[s]);
    else groups.set(root, [labels[s]]);
  }
  return [...groups.values()].filter((g) => g.length >= 2).sort((p, q) => q.length - p.length);
}
