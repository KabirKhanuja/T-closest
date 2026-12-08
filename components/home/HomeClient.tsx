"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { fetchCloud, fetchMeta, fetchSimilar, searchSongs } from "@/lib/client/api";
import { FEATURES, FEATURE_KEYS, featureIndex, type FeatureKey } from "@/lib/features";
import type { MetaResponse, SimilarRequest, SimilarResponse, Song } from "@/lib/types";

import CloudCanvas from "./CloudCanvas";
import Dimensions from "./Dimensions";
import Results from "./Results";
import SearchBox from "./SearchBox";
import styles from "./home.module.css";

const STARTERS = ["Kesariya", "Zehnaseeb", "Tum Hi Ho", "Channa Mereya", "Chaiyya Chaiyya"];

/** Which features make the clearest picture, best first. Used to pick the three axes. */
const AXIS_ORDER: FeatureKey[] = [
  "energy", "valence", "tempo", "danceability", "acousticness",
  "loudness", "speechiness", "liveness", "instrumentalness",
];

const START_VECTOR = [0.7, 0.7, 0.7, 0.1, 0.2, 0, 0.15, 0.7, 0.5];

type Mode = "song" | "describe";

interface Outcome {
  key: string;
  data: SimilarResponse | null;
  error: string | null;
}

const count = (n: number) => n.toLocaleString("en-US");

function pickAxes(features: FeatureKey[]): number[] {
  const chosen = AXIS_ORDER.filter((key) => features.includes(key)).slice(0, 3).map((key) => featureIndex(key));
  while (chosen.length < 3) chosen.push(-1);
  return chosen;
}

export default function HomeClient() {
  const [mode, setMode] = useState<Mode>("song");
  const [indianOnly, setIndianOnly] = useState(true);
  const [features, setFeatures] = useState<FeatureKey[]>([...FEATURE_KEYS]);
  const [t, setT] = useState(5);
  const [song, setSong] = useState<Song | null>(null);
  const [vector, setVector] = useState<number[]>(START_VECTOR);
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [cloud, setCloud] = useState<number[][] | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [progress, setProgress] = useState({ examined: 0, done: false });
  const [replay, setReplay] = useState(0);
  const [wide, setWide] = useState(false);

  const stageRef = useRef<HTMLElement>(null);

  /** Bring the drawing into view so the search can be watched as it runs. */
  const showStage = useCallback(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    stageRef.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, []);

  const pickSong = useCallback((picked: Song) => {
    setSong(picked);
    showStage();
  }, [showStage]);

  /* ---------- loading data ---------- */

  const loadSongByName = useCallback((name: string) => {
    setStartError(null);
    searchSongs(name, { limit: 1 })
      .then((found) => {
        if (found.length === 0) {
          setStartError(`"${name}" is not in the library.`);
          return;
        }
        setMode("song");
        setSong(found[0]);
        showStage();
      })
      .catch((err: unknown) => {
        setStartError(err instanceof Error ? err.message : "Could not reach the server.");
      });
  }, [showStage]);

  useEffect(() => {
    const controller = new AbortController();
    fetchMeta(controller.signal).then(setMeta).catch(() => undefined);
    return () => controller.abort();
  }, []);

  // Open on a real query so the page is never an empty shell.
  useEffect(() => {
    const controller = new AbortController();
    searchSongs(STARTERS[0], { limit: 1, signal: controller.signal })
      .then((found) => {
        if (found.length > 0) setSong((current) => current ?? found[0]);
        else setStartError("The song library is empty.");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setStartError(err instanceof Error ? err.message : "Could not reach the server.");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchCloud({ indianOnly, limit: 1500, signal: controller.signal })
      .then((res) => setCloud(res.points.map((p) => p.norm)))
      .catch(() => undefined);
    return () => controller.abort();
  }, [indianOnly]);

  /* ---------- the query ---------- */

  const request = useMemo<SimilarRequest | null>(() => {
    if (mode === "song") {
      return song ? { songIndex: song.index, features, t, indianOnly } : null;
    }
    return { vector, features, t, indianOnly };
  }, [mode, song, vector, features, t, indianOnly]);

  const requestKey = request ? JSON.stringify(request) : null;

  useEffect(() => {
    if (!requestKey) return;
    const body = JSON.parse(requestKey) as SimilarRequest;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchSimilar(body, controller.signal)
        .then((data) => {
          setWide(false);
          setProgress({ examined: 0, done: false });
          setOutcome({ key: requestKey, data, error: null });
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          const message = err instanceof Error ? err.message : "The search failed.";
          setOutcome((previous) => ({ key: requestKey, data: previous ? previous.data : null, error: message }));
        });
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [requestKey]);

  const response = outcome ? outcome.data : null;
  const loading = requestKey !== null && (!outcome || outcome.key !== requestKey);
  const error = outcome && outcome.key === requestKey ? outcome.error : null;

  const onProgress = useCallback((examined: number, done: boolean) => {
    setProgress({ examined, done });
  }, []);

  /* ---------- controls ---------- */

  const toggleFeature = (key: FeatureKey) => {
    setFeatures((current) => {
      if (current.includes(key)) return current.length > 1 ? current.filter((k) => k !== key) : current;
      return FEATURE_KEYS.filter((k) => k === key || current.includes(k));
    });
  };

  const setSlider = (k: number, value: number) => {
    setVector((current) => current.map((v, i) => (i === k ? value : v)));
  };

  /* ---------- derived ---------- */

  const shownFeatures = response ? response.features : features;
  const axes = useMemo(() => pickAxes(shownFeatures), [shownFeatures]);
  const axisLabels = axes.map((k) => (k >= 0 ? FEATURES[k].label : ""));
  const axisNames = axes.filter((k) => k >= 0).map((k) => FEATURES[k].label);

  const stats = response ? response.stats : null;
  const share = stats && stats.linearScan > 0 ? (stats.nodesVisited / stats.linearScan) * 100 : 0;
  const queryTitle = response ? (response.query ? response.query.name : "Your described song") : null;
  const queryArtists = response && response.query ? response.query.artists : null;
  // For the worked calculation, prefer a match that is not an exact copy.
  const top = response
    ? (response.results.find((r) => r.distance > 1e-6) ?? response.results[0] ?? null)
    : null;
  const topRank = response && top ? response.results.indexOf(top) + 1 : 0;

  return (
    <>
      {/* ---------- search ---------- */}
      <section className={styles.hero}>
        <div className="wrap">
          <h1 className={styles.title}>Find the songs closest to yours.</h1>
          <p className={styles.lede}>
            Every track is a point with nine coordinates, such as tempo, energy and mood. Pick a song and a
            k‑d tree finds its nearest neighbours among {meta ? count(meta.songs) : "15,000"} tracks,
            {" "}{meta ? count(meta.indianSongs) : "1,930"} of them from Indian films and artists.
          </p>

          <div className={styles.searchRow}>
            {mode === "song" ? (
              <SearchBox
                key={song ? song.index : "none"}
                initialText={song ? song.name : ""}
                indianOnly={indianOnly}
                onPick={pickSong}
              />
            ) : (
              <p className={styles.describeNote}>
                Set the nine sliders below. The closest real songs to that point appear as you move them.
              </p>
            )}
            <div className="seg" role="group" aria-label="How to choose the query">
              <button type="button" aria-pressed={mode === "song"} onClick={() => setMode("song")}>Search a song</button>
              <button type="button" aria-pressed={mode === "describe"} onClick={() => setMode("describe")}>Describe a song</button>
            </div>
          </div>

          <div className={styles.searchMeta}>
            <label className={styles.switch}>
              <input
                type="checkbox"
                role="switch"
                checked={indianOnly}
                onChange={(e) => setIndianOnly(e.target.checked)}
              />
              <span className={styles.switchTrack} aria-hidden="true" />
              <span>Bollywood only</span>
            </label>
            <p className={styles.starters}>
              <span>Try</span>
              {STARTERS.map((name) => (
                <button key={name} type="button" className={styles.textButton} onClick={() => loadSongByName(name)}>
                  {name}
                </button>
              ))}
            </p>
          </div>
          {startError && <p className={styles.error} role="alert">{startError}</p>}

          {mode === "describe" && (
            <div className={styles.sliders}>
              <div className={styles.sliderPresets}>
                <span>Set all nine at once</span>
                <button type="button" className="btn btn-quiet" onClick={() => setVector(FEATURES.map(() => 0))}>All low</button>
                <button type="button" className="btn btn-quiet" onClick={() => setVector(FEATURES.map(() => 0.5))}>All middle</button>
                <button type="button" className="btn btn-quiet" onClick={() => setVector(FEATURES.map(() => 1))}>All high</button>
                <button type="button" className="btn btn-quiet" onClick={() => setVector(START_VECTOR)}>Reset</button>
              </div>
              {FEATURES.map((f, k) => (
                <label key={f.key} className={styles.slider}>
                  <span className={styles.sliderName}>
                    {f.label}
                    <span className="mono nums">{vector[k].toFixed(2)}</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={vector[k]}
                    onChange={(e) => setSlider(k, Number(e.target.value))}
                  />
                  <span className={styles.sliderEnds}><span>{f.low}</span><span>{f.high}</span></span>
                </label>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ---------- the search, drawn ---------- */}
      <section className={styles.stage} ref={stageRef} aria-label="The search in three dimensions">
        <div className={`wrap ${styles.stageGrid}`}>
          <div className={styles.canvasFrame}>
            <CloudCanvas
              cloud={cloud}
              response={response}
              axes={axes}
              axisLabels={axisLabels}
              replay={replay}
              wide={wide}
              onProgress={onProgress}
            />
          </div>

          <div className={styles.stageSide}>
            <div>
              <p className={styles.stageLabel}>Query</p>
              <p className={styles.stageQuery}>{queryTitle ?? "Loading the library"}</p>
              {queryArtists && <p className={styles.stageArtists}>{queryArtists}</p>}
            </div>

            <div aria-live="off">
              <p className={styles.counter}>
                <span className="nums">{stats ? count(progress.examined) : "0"}</span>
              </p>
              <p className={styles.counterNote}>
                {stats
                  ? `of ${count(stats.n)} songs examined${progress.done ? "" : " so far"}`
                  : "songs examined"}
              </p>
              <div className={styles.meter} aria-hidden="true">
                <i style={{ width: stats ? `${Math.min(100, (progress.examined / Math.max(1, stats.n)) * 100)}%` : "0%" }} />
              </div>
            </div>

            {stats && (
              <div className={styles.stageFacts}>
                <p>
                  The k‑d tree looked at {count(stats.nodesVisited)} songs, {share < 10 ? share.toFixed(1) : Math.round(share)}%
                  {" "}of the {count(stats.linearScan)} a linear scan has to check.
                </p>
                <p>
                  {stats.matchesBruteForce
                    ? "The answer was checked against a full linear scan and is identical."
                    : "Warning: the k‑d tree and the linear scan returned different answers."}
                </p>
                {share > 50 && (
                  <p>
                    With K = {response?.K} the tree can rule out very little. Switch some features off and
                    watch this number fall.
                  </p>
                )}
              </div>
            )}

            <div className={styles.stageFoot}>
              <p>
                Axes: {axisNames.length ? axisNames.join(", ") : "none"}.
                {response && response.K > 3 ? ` The search uses all ${response.K} selected features, the picture shows three.` : ""}
                {" "}Drag to rotate.
              </p>
              <div className={styles.stageButtons}>
                <button type="button" className="btn btn-chalk-quiet" onClick={() => { setWide(false); setReplay((n) => n + 1); }} disabled={!response}>
                  Replay the search
                </button>
                <button type="button" className="btn btn-chalk-quiet" onClick={() => setWide((w) => !w)} disabled={!response || !progress.done}>
                  {wide ? "Move in on the matches" : "Show the whole library"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- results ---------- */}
      <section className={styles.resultsSection}>
        <div className={`wrap ${styles.resultsGrid}`}>
          <aside className={styles.controls} aria-label="Search settings">
            <div>
              <label className="field-label" htmlFor="t-range">T, how many matches</label>
              <div className={styles.tRow}>
                <input
                  id="t-range"
                  type="range"
                  min={1}
                  max={20}
                  value={t}
                  onChange={(e) => setT(Number(e.target.value))}
                />
                <output htmlFor="t-range" className="mono nums">{t}</output>
              </div>
            </div>

            <fieldset className={styles.features}>
              <legend>
                <span>Features that count</span>
                <span className="mono nums">K = {features.length}</span>
              </legend>
              {FEATURES.map((f) => {
                const on = features.includes(f.key);
                return (
                  <label key={f.key} className={styles.feature}>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={on && features.length === 1}
                      onChange={() => toggleFeature(f.key)}
                    />
                    <span>{f.label}</span>
                  </label>
                );
              })}
              <p className={styles.featuresNote}>
                At least one stays on. <a href="#dimensions">What these mean</a>
              </p>
            </fieldset>
          </aside>

          <div className={styles.resultsMain}>
            <div className={styles.resultsHead}>
              <h2>
                {response
                  ? `The ${response.results.length === 1 ? "closest song" : `${response.results.length} closest songs`}`
                  : "Closest songs"}
              </h2>
              <p aria-live="polite">
                {loading
                  ? "Searching."
                  : response
                    ? `to ${queryTitle}, measured over ${response.K} ${response.K === 1 ? "feature" : "features"}${indianOnly ? ", Bollywood only" : ""}.`
                    : ""}
              </p>
            </div>

            {error && <p className={styles.error} role="alert">{error} Change a setting or try again.</p>}

            {response ? (
              <div className={loading ? styles.stale : undefined}>
                <Results key={outcome ? outcome.key : "none"} response={response} />
              </div>
            ) : (
              !error && <p className={styles.empty}>Loading the song library.</p>
            )}
          </div>
        </div>
      </section>

      <Dimensions
        queryNorm={response ? response.queryNorm : null}
        queryValues={response && response.query ? response.query.values : null}
        queryName={response && response.query ? response.query.name : null}
        selected={features}
        example={top && response ? { rank: topRank, distance: top.distance, similarity: top.similarity, K: response.K } : null}
      />
    </>
  );
}
