"use client";

import SpotifyPlayer from "@/components/SpotifyPlayer";
import { FEATURES, featureIndex, formatFeature } from "@/lib/features";
import type { SongPair } from "@/lib/types";

import { isIdentical, percent } from "./format";
import styles from "./PairRow.module.css";

export default function PairRow({
  rank,
  pair,
  open,
  playing,
  onToggle,
  onPlay,
}: {
  rank: number;
  pair: SongPair;
  open: boolean;
  playing: boolean;
  onToggle: () => void;
  onPlay: () => void;
}) {
  const panelId = `pair-panel-${pair.a.index}-${pair.b.index}`;
  const exact = isIdentical(pair.distance);
  const sameArtists = pair.a.artists === pair.b.artists;

  return (
    <li className={styles.item} data-open={open}>
      <button type="button" className={styles.row} aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
        <span className={`${styles.rank} mono nums`}>{rank}</span>

        <span className={styles.songs}>
          <span className={styles.song}>
            <span className={styles.name}>{pair.a.name}</span>
            <span className={styles.artists}>{pair.a.artists}</span>
          </span>
          <span className={styles.song}>
            <span className={styles.name}>{pair.b.name}</span>
            <span className={styles.artists}>{sameArtists ? "Same artists" : pair.b.artists}</span>
          </span>
        </span>

        <span className={styles.score}>
          <span className={`${styles.percent} nums`} data-exact={exact}>{percent(pair.similarity, pair.distance)}</span>
          <span className={`${styles.distance} mono nums`}>d = {pair.distance.toFixed(4)}</span>
        </span>

        <span className={styles.toggle} aria-hidden="true">{open ? "Close" : "Compare"}</span>
      </button>

      {open && (
        <div className={styles.panel} id={panelId}>
          <div className="table-scroll">
            <table className={styles.compare}>
              <caption className="sr-only">
                Feature by feature comparison of {pair.a.name} and {pair.b.name}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Feature</th>
                  <th scope="col">First song</th>
                  <th scope="col">Second song</th>
                  <th scope="col">Match</th>
                </tr>
              </thead>
              <tbody>
                {pair.comparison.map((c) => {
                  const idx = featureIndex(c.key);
                  const match = Math.max(0, Math.min(1, c.match));
                  return (
                    <tr key={c.key} data-used={c.used}>
                      <th scope="row">
                        {FEATURES[idx].label}
                        {!c.used && <span className={styles.unused}>not counted</span>}
                      </th>
                      <td className="mono nums">{formatFeature(idx, c.a)}</td>
                      <td className="mono nums">{formatFeature(idx, c.b)}</td>
                      <td>
                        <span className={styles.match}>
                          <span className={styles.matchTrack} aria-hidden="true">
                            <span style={{ width: `${match * 100}%` }} />
                          </span>
                          <span className="mono nums">{(match * 100).toFixed(1).replace(/\.0$/, "")}%</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {playing ? (
            <div className={styles.players}>
              <div>
                <p className={styles.playerLabel}>{pair.a.name}</p>
                <SpotifyPlayer spotifyId={pair.a.spotifyId} title={pair.a.name} />
              </div>
              <div>
                <p className={styles.playerLabel}>{pair.b.name}</p>
                <SpotifyPlayer spotifyId={pair.b.spotifyId} title={pair.b.name} />
              </div>
            </div>
          ) : (
            <div className={styles.playRow}>
              <button type="button" className="btn btn-quiet" onClick={onPlay}>Play both</button>
              <span className={styles.playHint}>Loads two Spotify players side by side. Needs internet.</span>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
