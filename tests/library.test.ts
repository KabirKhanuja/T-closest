import { describe, expect, it } from "vitest";

import { FEATURE_KEYS } from "@/lib/features";
import { BadRequest, findClosestPairs, findSimilar, getLibrary, getMeta, sampleCloud, searchSongs } from "@/lib/server/library";

const ALL = [...FEATURE_KEYS];

describe("song library", () => {
  it("loads and scales every feature to [0, 1]", () => {
    const { songs } = getLibrary();
    expect(songs.length).toBeGreaterThan(10000);
    expect(getMeta().indianSongs).toBeGreaterThan(1500);
    for (const s of songs) {
      expect(s.norm.length).toBe(9);
      for (const v of s.norm) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });

  it("finds well known Hindi film songs by title", () => {
    for (const title of ["Kesariya", "Tum Hi Ho", "Channa Mereya", "Kabira", "Chaiyya Chaiyya"]) {
      const hits = searchSongs(title, false, 5);
      expect(hits.length, title).toBeGreaterThan(0);
      expect(hits[0].name.toLowerCase()).toContain(title.toLowerCase());
    }
  });

  it("searches by artist and respects the Indian filter", () => {
    const hits = searchSongs("arijit singh", true, 10);
    expect(hits.length).toBe(10);
    expect(hits.every((s) => s.indian)).toBe(true);
    expect(searchSongs("zzzz no such song", false, 5)).toEqual([]);
  });
});

describe("similar songs", () => {
  it("returns T matches that agree with a linear scan, never the song itself", () => {
    const [query] = searchSongs("Kesariya", true, 1);
    for (const features of [ALL, ["tempo", "energy"], ["valence"]] as const) {
      for (const indianOnly of [false, true]) {
        const res = findSimilar({ songIndex: query.index, features: [...features], t: 5, indianOnly });
        expect(res.results.length).toBe(5);
        expect(res.K).toBe(features.length);
        expect(res.stats.matchesBruteForce).toBe(true);
        expect(res.results.every((r) => r.song.index !== query.index)).toBe(true);
        if (indianOnly) expect(res.results.every((r) => r.song.indian)).toBe(true);
        for (let i = 1; i < res.results.length; i++) {
          expect(res.results[i].distance).toBeGreaterThanOrEqual(res.results[i - 1].distance);
        }
        for (const r of res.results) {
          expect(r.similarity).toBeGreaterThanOrEqual(0);
          expect(r.similarity).toBeLessThanOrEqual(1);
          expect(r.comparison.length).toBe(9);
          expect(r.comparison.filter((c) => c.used).length).toBe(features.length);
        }
        expect(res.trace.norm.length).toBe(res.trace.indices.length * 9);
        expect(res.trace.indices.length).toBeLessThanOrEqual(700);
        expect(res.trace.total).toBe(res.stats.nodesVisited);
      }
    }
  });

  it("visits fewer songs than a linear scan when K is small", () => {
    const [query] = searchSongs("Tum Hi Ho", false, 1);
    const res = findSimilar({ songIndex: query.index, features: ["tempo", "energy"], t: 5 });
    expect(res.stats.nodesVisited).toBeLessThan(res.stats.linearScan / 10);
  });

  it("accepts a made-up point", () => {
    const res = findSimilar({ vector: [0.8, 0.9, 0.8, 0.1, 0.1, 0, 0.2, 0.9, 0.6], features: ALL, t: 3 });
    expect(res.query).toBeNull();
    expect(res.results.length).toBe(3);
    expect(res.stats.matchesBruteForce).toBe(true);
  });

  it("rejects bad input with BadRequest", () => {
    expect(() => findSimilar({ songIndex: 0, features: [], t: 5 })).toThrow(BadRequest);
    expect(() => findSimilar({ songIndex: -1, features: ALL, t: 5 })).toThrow(BadRequest);
    expect(() => findSimilar({ songIndex: 0, features: ALL, t: 0 })).toThrow(BadRequest);
    expect(() => findSimilar({ features: ALL, t: 5 })).toThrow(BadRequest);
    expect(() => findSimilar({ songIndex: 0, features: ["bogus" as never], t: 5 })).toThrow(BadRequest);
  });
});

describe("closest pairs in the library", () => {
  it("matches brute force on the Indian subset and on the full library", () => {
    for (const indianOnly of [true, false]) {
      const res = findClosestPairs({ features: ALL, t: 20, indianOnly });
      expect(res.pairs.length).toBe(20);
      expect(res.stats.resultsMatch).toBe(true);
      expect(res.stats.bruteForce?.distanceComputations).toBe(res.totalPairs);
      expect(res.stats.divideAndConquer.distanceComputations).toBeLessThan(res.totalPairs);
      for (const p of res.pairs) expect(p.a.index).not.toBe(p.b.index);
      for (const g of res.groups) expect(g.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("can skip the brute force comparison", () => {
    const res = findClosestPairs({ features: ["tempo", "valence", "energy"], t: 5, indianOnly: true, compare: false });
    expect(res.stats.bruteForce).toBeNull();
    expect(res.stats.resultsMatch).toBeNull();
  });
});

describe("cloud sample", () => {
  it("returns an even sample no larger than the limit", () => {
    const all = sampleCloud(false, 1500);
    expect(all.points.length).toBe(1500);
    const indian = sampleCloud(true, 5000);
    expect(indian.points.length).toBe(indian.n);
    expect(indian.points.every((p) => p.indian)).toBe(true);
  });
});
