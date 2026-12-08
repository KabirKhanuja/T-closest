"use client";

/**
 * The T matches: a similarity percentage each, what is alike and what
 * differs in plain words, a nine-feature comparison, and side by side
 * listening for one chosen match.
 */
import { useState } from "react";

import SpotifyPlayer from "@/components/SpotifyPlayer";
import { FEATURES, featureIndex, formatFeature } from "@/lib/features";
import type { FeatureComparison, SimilarMatch, SimilarResponse } from "@/lib/types";

import styles from "./home.module.css";

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

/** "Tempo 94 vs 95 BPM", or "Tempo 95 BPM" when the query is a made-up point. */
function describe(c: FeatureComparison, hasQueryValues: boolean): string {
  const idx = featureIndex(c.key);
  const info = FEATURES[idx];
  if (!hasQueryValues) return `${info.label} ${formatFeature(idx, c.b)}`;
  return `${info.label} ${c.a.toFixed(info.digits)} vs ${formatFeature(idx, c.b)}`;
}

function Summary({ match, hasQueryValues }: { match: SimilarMatch; hasQueryValues: boolean }) {
  const used = match.comparison.filter((c) => c.used);
  const alike = used.slice(0, Math.min(2, Math.max(1, used.length - 1)));
  const different = used.length > 1 ? used[used.length - 1] : null;
  return (
    <dl className={styles.summary}>
      <div>
        <dt>Most alike</dt>
        <dd>{alike.map((c) => describe(c, hasQueryValues)).join(", ")}</dd>
      </div>
      {different && (
        <div>
          <dt>Most different</dt>
          <dd>
            {describe(different, hasQueryValues)}
            {different.match > 0.97 ? " (still close)" : ""}
          </dd>
        </div>
      )}
    </dl>
  );
}

function Comparison({ match, hasQueryValues, queryLabel }: { match: SimilarMatch; hasQueryValues: boolean; queryLabel: string }) {
  // Show the nine features in their fixed order so rows line up across matches.
  const rows = FEATURES.map((info) => match.comparison.find((c) => c.key === info.key)).filter(
    (c): c is FeatureComparison => Boolean(c),
  );
  return (
    <div className={styles.compare}>
      <p className={styles.compareKey}>
        <span><i className={styles.keyQuery} /> {queryLabel}</span>
        <span><i className={styles.keyMatch} /> This match</span>
      </p>
      <ul>
        {rows.map((c) => {
          const idx = featureIndex(c.key);
          const info = FEATURES[idx];
          return (
            <li key={c.key} className={c.used ? undefined : styles.unused}>
              <span className={styles.compareName}>{info.label}</span>
              <span className={styles.scale} aria-hidden="true">
                <i className={styles.dotQuery} style={{ left: `${c.aNorm * 100}%` }} />
                <i className={styles.dotMatch} style={{ left: `${c.bNorm * 100}%` }} />
              </span>
              <span className={`${styles.compareValues} nums`}>
                {hasQueryValues ? `${c.a.toFixed(info.digits)} vs ` : ""}
                {formatFeature(idx, c.b)}
              </span>
              <span className={`${styles.compareMatch} nums`}>
                {c.used ? `${Math.round(c.match * 100)}% alike` : "not counted"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function Results({ response }: { response: SimilarResponse }) {
  const [openIndex, setOpenIndex] = useState<number | null>(response.results[0]?.song.index ?? null);
  const [listenIndex, setListenIndex] = useState<number | null>(null);

  const query = response.query;
  const hasQueryValues = query !== null;
  const queryLabel = query ? query.name : "Your described song";

  if (response.results.length === 0) {
    return <p className={styles.empty}>No other songs are in this set. Turn off Bollywood only to search the whole library.</p>;
  }

  return (
    <ol className={styles.results}>
      {response.results.map((match, i) => {
        const song = match.song;
        const open = openIndex === song.index;
        const listening = listenIndex === song.index;
        return (
          <li key={song.index} className={styles.result}>
            <div className={styles.resultHead}>
              <span className={`${styles.rank} nums`}>{i + 1}</span>
              <div className={styles.resultTitle}>
                <h3>{song.name}</h3>
                <p>{song.artists}</p>
              </div>
              <p className={styles.score}>
                <span className="nums">{percent(match.similarity)}</span>
                <small>similar</small>
              </p>
            </div>

            <div className={styles.resultBody}>
              <Summary match={match} hasQueryValues={hasQueryValues} />
              {match.distance < 1e-9 && query && (
                <p className={styles.sameNote}>
                  Identical on every feature in use. This is most likely the same recording listed under
                  another title.
                </p>
              )}

              <div className={styles.resultActions}>
                <button
                  type="button"
                  className={styles.textButton}
                  aria-expanded={open}
                  onClick={() => setOpenIndex(open ? null : song.index)}
                >
                  {open ? "Hide the nine features" : "Compare all nine features"}
                </button>
                <button
                  type="button"
                  className={styles.textButton}
                  aria-expanded={listening}
                  onClick={() => setListenIndex(listening ? null : song.index)}
                >
                  {listening ? "Close the players" : query ? "Listen side by side" : "Listen"}
                </button>
              </div>

              {open && <Comparison match={match} hasQueryValues={hasQueryValues} queryLabel={queryLabel} />}

              {listening && (
                <div className={query ? styles.listen : styles.listenSingle}>
                  {query && (
                    <div>
                      <p className={styles.listenLabel}>Your song</p>
                      <SpotifyPlayer spotifyId={query.spotifyId} title={query.name} />
                    </div>
                  )}
                  <div>
                    <p className={styles.listenLabel}>Match {i + 1}</p>
                    <SpotifyPlayer spotifyId={song.spotifyId} title={song.name} />
                  </div>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
