import { describe, expect, it } from "vitest";

import { recordClosestPair } from "@/lib/algo/closestPair2d";
import { closestPairsBrute, closestPairsDC } from "@/lib/algo/closestPairs";
import { BoundedHeap } from "@/lib/algo/heap";
import { KdTree, nearestBrute } from "@/lib/algo/kdtree";
import { groupPairs, UnionFind } from "@/lib/algo/unionFind";

// Small deterministic generator so failures can be reproduced.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type Kind = "uniform" | "grid" | "clustered";

function makePoints(n: number, K: number, kind: Kind, rand: () => number): Float64Array {
  const X = new Float64Array(n * K);
  for (let i = 0; i < n * K; i++) {
    if (kind === "uniform") X[i] = rand();
    else if (kind === "grid") X[i] = Math.floor(rand() * 6) / 6; // many ties and exact duplicates
    else X[i] = Math.floor(rand() * 4) / 4 + (rand() - 0.5) * 0.02; // tight clusters
  }
  return X;
}

function expectSameDistances(got: number[], want: number[]) {
  expect(got.length).toBe(want.length);
  for (let i = 0; i < want.length; i++) expect(got[i]).toBeCloseTo(want[i], 9);
}

describe("BoundedHeap", () => {
  it("keeps the T smallest values and reports the T-th as the bound", () => {
    const heap = new BoundedHeap(3);
    expect(heap.bound()).toBe(Infinity);
    [9, 4, 16, 1, 25, 0.25].forEach((d, i) => heap.offer(d, i, i + 100));
    expect(heap.bound()).toBe(4);
    expect(heap.sorted().map((e) => e.dist)).toEqual([0.5, 1, 2]);
  });

  it("rejects a candidate that only ties the bound", () => {
    const heap = new BoundedHeap(1);
    expect(heap.offer(4, 0, 1)).toBe(true);
    expect(heap.offer(4, 2, 3)).toBe(false);
    expect(heap.offer(3, 4, 5)).toBe(true);
  });

  it("matches a full sort on random input", () => {
    const rand = rng(7);
    const values = Array.from({ length: 500 }, () => rand());
    const heap = new BoundedHeap(40);
    values.forEach((v, i) => heap.offer(v, i, -1));
    const want = values.slice().sort((a, b) => a - b).slice(0, 40).map(Math.sqrt);
    expectSameDistances(heap.sorted().map((e) => e.dist), want);
  });
});

describe("closest pairs: divide and conquer equals brute force", () => {
  const kinds: Kind[] = ["uniform", "grid", "clustered"];
  for (const kind of kinds) {
    for (const K of [1, 2, 3, 4, 6, 9]) {
      it(`${kind} points, K = ${K}`, () => {
        const rand = rng(1000 + K);
        for (const n of [0, 1, 2, 3, 4, 7, 50, 333, 900]) {
          for (const T of [1, 2, 10, 75]) {
            const X = makePoints(n, K, kind, rand);
            const brute = closestPairsBrute(X, n, K, T);
            const dc = closestPairsDC(X, n, K, T);

            expectSameDistances(dc.pairs.map((p) => p.dist), brute.pairs.map((p) => p.dist));
            expect(dc.pairs.length).toBe(Math.min(T, (n * (n - 1)) / 2 || 0));

            // No pair reported twice, and every reported distance is real.
            const seen = new Set(dc.pairs.map((p) => `${p.a}:${p.b}`));
            expect(seen.size).toBe(dc.pairs.length);
            for (const p of dc.pairs) {
              expect(p.a).toBeLessThan(p.b);
              let s = 0;
              for (let k = 0; k < K; k++) s += (X[p.a * K + k] - X[p.b * K + k]) ** 2;
              expect(p.dist).toBeCloseTo(Math.sqrt(s), 12);
            }
          }
        }
      });
    }
  }

  it("computes far fewer distances than brute force in low dimensions", () => {
    const rand = rng(42);
    const n = 4000, K = 2;
    const X = makePoints(n, K, "uniform", rand);
    const brute = closestPairsBrute(X, n, K, 10);
    const dc = closestPairsDC(X, n, K, 10);
    expect(brute.distanceComputations).toBe((n * (n - 1)) / 2);
    expect(dc.distanceComputations).toBeLessThan(brute.distanceComputations / 50);
  });
});

describe("k-d tree equals a linear scan", () => {
  for (const K of [1, 2, 3, 5, 9]) {
    it(`K = ${K}`, () => {
      const rand = rng(2000 + K);
      for (const kind of ["uniform", "grid", "clustered"] as Kind[]) {
        for (const n of [1, 2, 5, 64, 700]) {
          const X = makePoints(n, K, kind, rand);
          const tree = new KdTree(X, n, K);
          for (const T of [1, 5, 30]) {
            const q = Array.from({ length: K }, rand);
            const exclude = n > 1 ? Math.floor(rand() * n) : -1;
            const want = nearestBrute(X, n, K, q, T, exclude);
            const got = tree.nearest(q, T, { exclude, trace: true });
            expectSameDistances(got.neighbours.map((p) => p.dist), want.neighbours.map((p) => p.dist));
            expect(got.neighbours.every((p) => p.id !== exclude)).toBe(true);
            expect(got.visitOrder?.length).toBe(got.nodesVisited);
            expect(got.nodesVisited).toBeLessThanOrEqual(n);
          }
        }
      }
    });
  }

  it("visits a small part of the tree in low dimensions", () => {
    const rand = rng(99);
    const n = 8000, K = 2;
    const X = makePoints(n, K, "uniform", rand);
    const tree = new KdTree(X, n, K);
    const got = tree.nearest([0.5, 0.5], 5);
    expect(got.nodesVisited).toBeLessThan(n / 20);
  });
});

describe("union-find", () => {
  it("joins and finds", () => {
    const uf = new UnionFind(6);
    expect(uf.union(0, 1)).toBe(true);
    expect(uf.union(1, 2)).toBe(true);
    expect(uf.union(0, 2)).toBe(false);
    expect(uf.find(2)).toBe(uf.find(0));
    expect(uf.find(3)).not.toBe(uf.find(0));
  });

  it("groups chained pairs", () => {
    const groups = groupPairs([[10, 20], [20, 30], [40, 50], [70, 70]]);
    expect(groups.map((g) => g.slice().sort((a, b) => a - b))).toEqual([[10, 20, 30], [40, 50]]);
  });
});

describe("2D closest pair recording", () => {
  it("ends on the true closest pair and counts fewer comparisons than brute force", () => {
    const rand = rng(5);
    for (const n of [2, 3, 4, 9, 40, 200]) {
      const pts = Array.from({ length: n }, () => ({ x: rand(), y: rand() }));
      const { points, steps } = recordClosestPair(pts);
      const last = steps[steps.length - 1];
      expect(last.type).toBe("final");

      let want = Infinity;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          want = Math.min(want, Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y));
        }
      }
      expect(last.best?.d).toBeCloseTo(want, 12);
      if (n >= 40) expect(last.comparisons).toBeLessThan((n * (n - 1)) / 2);
      for (let i = 1; i < steps.length; i++) {
        expect(steps[i].comparisons).toBeGreaterThanOrEqual(steps[i - 1].comparisons);
      }
    }
  });

  it("handles zero and one point", () => {
    expect(recordClosestPair([]).steps.length).toBe(1);
    expect(recordClosestPair([{ x: 0.5, y: 0.5 }]).steps.length).toBe(1);
  });
});
