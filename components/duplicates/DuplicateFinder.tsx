"use client";

import { useEffect, useMemo, useState } from "react";

import { fetchCloud, fetchMeta, fetchPairs } from "@/lib/client/api";
import { FEATURES, FEATURE_KEYS, type FeatureKey } from "@/lib/features";
import type { CloudResponse, MetaResponse, PairsResponse, Song } from "@/lib/types";

import styles from "./DuplicateFinder.module.css";
import { count, isIdentical } from "./format";
import PairRow from "./PairRow";
import Proof from "./Proof";
import SongMap from "./SongMap";

interface Settings {
  features: FeatureKey[];
  t: number;
  indianOnly: boolean;
}

/** One press of Run. A new id means a new request. */
interface Run extends Settings {
  id: number;
}

type Outcome = { id: number; error: string | null };

const INITIAL: Run = { id: 0, features: [...FEATURE_KEYS], t: 20, indianOnly: true };

function sameSettings(a: Settings, b: Settings): boolean {
  return a.t === b.t && a.indianOnly === b.indianOnly && a.features.join() === b.features.join();
}

export default function DuplicateFinder() {
  const [settings, setSettings] = useState<Settings>(INITIAL);
  const [run, setRun] = useState<Run>(INITIAL);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [data, setData] = useState<PairsResponse | null>(null);
  const [dataRun, setDataRun] = useState<Run | null>(null);
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [cloud, setCloud] = useState<{ indianOnly: boolean; data: CloudResponse | null; error: string | null } | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);

  const loading = outcome?.id !== run.id;
  const error = !loading ? outcome?.error ?? null : null;
  const dirty = !sameSettings(settings, run);

  // Run the search whenever Run is pressed (and once on load).
  useEffect(() => {
    const ctrl = new AbortController();
    fetchPairs({ features: run.features, t: run.t, indianOnly: run.indianOnly, compare: true }, ctrl.signal)
      .then((res) => {
        setData(res);
        setDataRun(run);
        setOpen(null);
        setPlaying(null);
        setOutcome({ id: run.id, error: null });
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setOutcome({ id: run.id, error: err instanceof Error ? err.message : "The search failed." });
      });
    return () => ctrl.abort();
  }, [run]);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchMeta(ctrl.signal).then(setMeta).catch(() => undefined);
    return () => ctrl.abort();
  }, []);

  // Background points for the map. All Bollywood songs, or a sample of the full library.
  const cloudScope = run.indianOnly;
  useEffect(() => {
    const ctrl = new AbortController();
    fetchCloud({ indianOnly: cloudScope, limit: cloudScope ? 4000 : 1500, signal: ctrl.signal })
      .then((res) => setCloud({ indianOnly: cloudScope, data: res, error: null }))
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setCloud({
          indianOnly: cloudScope,
          data: null,
          error: err instanceof Error ? err.message : "The map could not load.",
        });
      });
    return () => ctrl.abort();
  }, [cloudScope]);

  const toggleFeature = (key: FeatureKey) => {
    setSettings((s) => {
      const on = s.features.includes(key);
      if (on && s.features.length === 1) return s;
      const next = on ? s.features.filter((k) => k !== key) : [...s.features, key];
      return { ...s, features: FEATURE_KEYS.filter((k) => next.includes(k)) };
    });
  };

  const start = () => setRun((r) => ({ ...settings, id: r.id + 1 }));

  const songsByIndex = useMemo(() => {
    const map = new Map<number, Song>();
    for (const p of data?.pairs ?? []) {
      map.set(p.a.index, p.a);
      map.set(p.b.index, p.b);
    }
    return map;
  }, [data]);

  const identical = data ? data.pairs.filter((p) => isIdentical(p.distance)).length : 0;
  const bigGroups = data ? data.groups.filter((g) => g.length >= 3) : [];
  const scopeNoun = dataRun?.indianOnly ? "Bollywood and Indian film songs" : "songs";

  // What the in-progress line can promise before the answer is back.
  const pending = meta ? (run.indianOnly ? meta.indianSongs : meta.songs) : null;
  const pendingPairs = pending ? (pending * (pending - 1)) / 2 : null;

  const K = settings.features.length;

  return (
    <>
      <section className={styles.hero}>
        <div className="wrap">
          <h1 className={styles.title}>The closest pairs in the library.</h1>
          <p className={styles.lede}>
            Every song is a point in K dimensions. The T closest pairs of points are the songs most alike. At
            the very top of the list sit the duplicates: one recording, listed under two titles.
          </p>
        </div>
      </section>

      <section className={styles.finder} aria-labelledby="finder-heading">
        <div className={`wrap ${styles.finderGrid}`}>
          <form
            className={styles.controls}
            onSubmit={(e) => {
              e.preventDefault();
              start();
            }}
          >
            <h2 id="finder-heading" className="sr-only">Search settings</h2>

            <div>
              <span className="field-label" id="scope-label">Library</span>
              <div className={`seg ${styles.scope}`} role="group" aria-labelledby="scope-label">
                <button
                  type="button"
                  aria-pressed={settings.indianOnly}
                  onClick={() => setSettings((s) => ({ ...s, indianOnly: true }))}
                >
                  Bollywood only
                </button>
                <button
                  type="button"
                  aria-pressed={!settings.indianOnly}
                  onClick={() => setSettings((s) => ({ ...s, indianOnly: false }))}
                >
                  Everything
                </button>
              </div>
              {meta && (
                <p className={styles.hint}>
                  {count(settings.indianOnly ? meta.indianSongs : meta.songs)} songs
                </p>
              )}
            </div>

            <div>
              <label className="field-label" htmlFor="dup-t">T, how many pairs to return</label>
              <div className={styles.tRow}>
                <input
                  id="dup-t"
                  type="range"
                  min={5}
                  max={100}
                  step={5}
                  value={settings.t}
                  onChange={(e) => setSettings((s) => ({ ...s, t: Number(e.target.value) }))}
                />
                <output htmlFor="dup-t" className="mono nums">{settings.t}</output>
              </div>
            </div>

            <fieldset className={styles.features}>
              <legend>
                <span>Features that count</span>
                <span className="mono">K = {K}</span>
              </legend>
              {FEATURES.map((f) => {
                const on = settings.features.includes(f.key);
                return (
                  <label key={f.key} className={styles.feature} data-on={on}>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={on && K === 1}
                      onChange={() => toggleFeature(f.key)}
                    />
                    <span>{f.label}</span>
                  </label>
                );
              })}
              <button
                type="button"
                className={styles.textButton}
                disabled={K === FEATURE_KEYS.length}
                onClick={() => setSettings((s) => ({ ...s, features: [...FEATURE_KEYS] }))}
              >
                Use all nine
              </button>
            </fieldset>

            <div className={styles.runBlock}>
              <button type="submit" className={`btn btn-primary ${styles.run}`} disabled={loading}>
                {loading ? "Searching" : `Find the ${settings.t} closest pairs`}
              </button>
              {dirty && !loading && <p className={styles.hint}>Settings changed. Run again to update the list.</p>}
            </div>
          </form>

          <div className={styles.results} aria-busy={loading}>
            <div className={styles.status} role="status" aria-live="polite">
              {loading && (
                <p className={styles.progress}>
                  <span className={styles.spinner} aria-hidden="true" />
                  <span>
                    Running divide and conquer, then brute force for comparison
                    {pendingPairs ? `: all ${count(pendingPairs)} pairs` : ""}.
                    {pendingPairs && pendingPairs > 20_000_000 ? " Brute force needs about a second here." : ""}
                  </span>
                </p>
              )}
              {error && (
                <p className={styles.error}>
                  {error} <button type="button" className={styles.textButton} onClick={start}>Try again</button>
                </p>
              )}
            </div>

            {data && dataRun && (
              <div className={loading ? styles.stale : undefined}>
                <h2 className={styles.resultsTitle}>
                  The {data.pairs.length} closest pairs among {count(data.n)} {scopeNoun}
                </h2>
                <p className={styles.resultsNote}>
                  {identical > 0
                    ? `${identical} of them ${identical === 1 ? "is" : "are"} identical on ${
                        data.K === 1 ? "the one feature" : `all ${data.K} features`
                      } in use. Read the two titles in each row.`
                    : `No two songs are identical on ${data.K === 1 ? "this feature" : `these ${data.K} features`}. These are the nearest misses.`}
                </p>

                <ol className={styles.list}>
                  {data.pairs.map((pair, i) => (
                    <PairRow
                      key={`${pair.a.index}-${pair.b.index}`}
                      rank={i + 1}
                      pair={pair}
                      open={open === i}
                      playing={playing === i}
                      onToggle={() => {
                        setOpen(open === i ? null : i);
                        setPlaying(null);
                      }}
                      onPlay={() => setPlaying(i)}
                    />
                  ))}
                </ol>
              </div>
            )}

            {!data && !loading && !error && <p className={styles.hint}>No results yet.</p>}
          </div>
        </div>
      </section>

      {data && (
        <section className={styles.proof} aria-labelledby="proof-heading">
          <div className="wrap">
            <Proof data={data} headingId="proof-heading" />
          </div>
        </section>
      )}

      <section className={styles.mapSection} aria-labelledby="map-heading">
        <div className="wrap">
          <SongMap
            headingId="map-heading"
            cloud={cloud && cloud.indianOnly === cloudScope ? cloud.data : null}
            cloudError={cloud && cloud.indianOnly === cloudScope ? cloud.error : null}
            pairs={data?.pairs ?? []}
            usedKeys={data?.features ?? []}
            activePair={open}
          />
        </div>
      </section>

      {data && (
        <section className={styles.groups} aria-labelledby="groups-heading">
          <div className={`wrap ${styles.groupsGrid}`}>
            <div>
              <h2 id="groups-heading">Chains become groups.</h2>
              <p className={styles.groupsText}>
                If A matches B and B matches C, all three belong together. A union-find structure joins the
                two songs of every returned pair, and whatever ends up connected is one group.
              </p>
            </div>
            <div>
              {bigGroups.length === 0 ? (
                <p className={styles.groupsEmpty}>
                  Among these {data.pairs.length} pairs no song appears twice, so every group is just a pair.
                  Raise T or switch off some features and chains start to form.
                </p>
              ) : (
                <ul className={styles.groupList}>
                  {bigGroups.map((group) => (
                    <li key={group.join("-")}>
                      <p className={styles.groupSize}>Group of {group.length}</p>
                      <ul>
                        {group.map((index) => {
                          const song = songsByIndex.get(index);
                          return song ? (
                            <li key={index}>
                              <span className={styles.groupSong}>{song.name}</span>
                              <span className={styles.groupArtist}>{song.artists}</span>
                            </li>
                          ) : null;
                        })}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
