/**
 * The nine dimensions in plain words, with the current query marked on each
 * scale, and how the similarity percentage is worked out.
 */
import type { CSSProperties } from "react";

import { FEATURES, formatFeature, type FeatureKey } from "@/lib/features";

import styles from "./home.module.css";

interface Props {
  /** Scaled coordinates of the current query, if there is one. */
  queryNorm: number[] | null;
  /** Raw values of the query song. Null for a made-up point. */
  queryValues: number[] | null;
  queryName: string | null;
  selected: FeatureKey[];
  /** A real example for the worked calculation. */
  example: { rank: number; distance: number; similarity: number; K: number } | null;
}

export default function Dimensions({ queryNorm, queryValues, queryName, selected, example }: Props) {
  const K = selected.length;
  return (
    <section className={styles.dimensions} id="dimensions">
      <div className={`wrap ${styles.dimensionsGrid}`}>
        <div className={styles.dimensionsIntro}>
          <h2>Nine numbers describe every song</h2>
          <p>
            Spotify publishes these nine audio features for each track. Put together they are the song&apos;s
            coordinates, so a song is a point in a space with up to nine dimensions. The features you
            switch on are the K dimensions the search measures distance in.
          </p>

          <h3>Where the percentage comes from</h3>
          <p>
            Each feature is first scaled to run from 0 to 1. The distance between two songs is the usual
            straight-line distance over the K chosen features.
          </p>
          <p className={styles.formula}>
            <span className="math">d = √( (a₁ − b₁)² + … + (a<sub>K</sub> − b<sub>K</sub>)² )</span>
            <span className="math">similarity = 1 − d / √K</span>
          </p>
          <p>
            Two songs can differ by at most 1 on each feature, so the largest possible distance is √K.
            Dividing by it turns any distance into a share of the worst case. Identical songs score 100%.
          </p>
          {example && (
            <p className={styles.worked}>
              For match {example.rank} right now: d = <span className="math nums">{example.distance.toFixed(4)}</span>,
              K = <span className="math nums">{example.K}</span>, so
              1 − {example.distance.toFixed(4)} / {Math.sqrt(example.K).toFixed(3)} ={" "}
              <span className="math nums">{(example.similarity * 100).toFixed(1)}%</span>.
            </p>
          )}
        </div>

        <ol className={styles.dimensionList}>
          {FEATURES.map((f, k) => {
            const on = selected.includes(f.key);
            const position = queryNorm ? queryNorm[k] : null;
            return (
              <li
                key={f.key}
                className={on ? undefined : styles.dimensionOff}
                style={{ "--fc": `var(--f-${f.key})` } as CSSProperties}
              >
                <div className={styles.dimensionHead}>
                  <h3>{f.label}</h3>
                  <span className={styles.dimensionState}>{on ? "in use" : "switched off"}</span>
                </div>
                <p>{f.description}</p>
                <div className={styles.dimensionScale}>
                  <span>{f.low}</span>
                  <span className={styles.dimensionTrack} aria-hidden="true">
                    {position !== null && <b style={{ width: `${position * 100}%` }} />}
                    {position !== null && <i style={{ left: `${position * 100}%` }} />}
                  </span>
                  <span>{f.high}</span>
                </div>
                {position !== null && (
                  <p className={styles.dimensionValue}>
                    {queryName ?? "Your described song"}:{" "}
                    <span className="mono nums">
                      {queryValues ? formatFeature(k, queryValues[k]) : `${position.toFixed(2)} on the 0 to 1 scale`}
                    </span>
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <p className={`wrap ${styles.dimensionsFoot}`}>
        K is currently {K}. Switching a feature off removes that dimension, and songs that differed only
        there move closer together.
      </p>
    </section>
  );
}
