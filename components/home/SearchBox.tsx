"use client";

/**
 * Song search with suggestions. Only songs that exist in the library can be
 * picked, so a search never ends in an empty result.
 */
import { useEffect, useId, useRef, useState } from "react";

import { searchSongs } from "@/lib/client/api";
import type { Song } from "@/lib/types";

import styles from "./home.module.css";

interface Props {
  /** Text to start with, usually the current song's title. */
  initialText: string;
  indianOnly: boolean;
  onPick: (song: Song) => void;
}

interface Suggestions {
  /** The query and filter these suggestions belong to. */
  key: string;
  songs: Song[];
  error: string | null;
}

export default function SearchBox({ initialText, indianOnly, onPick }: Props) {
  const [text, setText] = useState(initialText);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [suggestions, setSuggestions] = useState<Suggestions | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const key = `${indianOnly ? 1 : 0}|${text.trim().toLowerCase()}`;
  const current = suggestions && suggestions.key === key ? suggestions : null;
  const songs = current ? current.songs : [];

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const query = text.trim();
    const timer = setTimeout(() => {
      searchSongs(query, { indianOnly, limit: 8, signal: controller.signal })
        .then((found) => setSuggestions({ key, songs: found, error: null }))
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          const message = err instanceof Error ? err.message : "The search failed.";
          setSuggestions({ key, songs: [], error: message });
        });
    }, 140);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, text, indianOnly, key]);

  const pick = (song: Song) => {
    setText(song.name);
    setOpen(false);
    setActive(-1);
    onPick(song);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) { setOpen(true); return; }
      if (songs.length) setActive((active + 1) % songs.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (songs.length) setActive((active - 1 + songs.length) % songs.length);
    } else if (e.key === "Enter") {
      if (!open) return;
      e.preventDefault();
      const song = songs[active >= 0 ? active : 0];
      if (song) pick(song);
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  };

  const activeId = open && active >= 0 && active < songs.length ? `${listId}-${active}` : undefined;

  return (
    <div
      className={styles.search}
      ref={rootRef}
      onBlur={(e) => {
        if (!rootRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <label className="sr-only" htmlFor={`${listId}-input`}>Search for a song</label>
      <input
        id={`${listId}-input`}
        className={styles.searchInput}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        autoComplete="off"
        spellCheck={false}
        placeholder={indianOnly ? "Search a Bollywood song or artist" : "Search a song or artist"}
        value={text}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); }}
        onFocus={(e) => { setOpen(true); e.target.select(); }}
        onKeyDown={onKeyDown}
      />

      {open && (
        <div className={styles.suggest}>
          <ul id={listId} role="listbox" aria-label="Matching songs">
            {songs.map((song, i) => (
              <li
                key={song.index}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? styles.suggestActive : undefined}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(song)}
              >
                <span className={styles.suggestName}>{song.name}</span>
                <span className={styles.suggestArtist}>{song.artists}</span>
              </li>
            ))}
          </ul>
          {!current && <p className={styles.suggestNote}>Searching the library.</p>}
          {current && current.error && <p className={styles.suggestNote} role="alert">{current.error}</p>}
          {current && !current.error && songs.length === 0 && (
            <p className={styles.suggestNote}>
              No song in the library matches that.
              {indianOnly ? " Check the spelling, or turn off Bollywood only." : " Check the spelling or try the artist."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
