"""Builds data/songs.json from the public Spotify Tracks Dataset.

Source (114,000 tracks, 114 genres, with Spotify audio features):
  https://huggingface.co/datasets/maharshipandya/spotify-tracks-dataset

Usage:
  python3 scripts/build_dataset.py path/to/dataset.csv data/songs.json

Selection:
  1. Every track tagged "indian" or "pop-film" (Indian film music).
  2. The most popular remaining tracks, until the library holds LIMIT songs.
A track listed under several genres is kept once. Exact repeats of the same
title by the same artists are also kept once (the most popular copy), so the
duplicates the app finds are the interesting ones: the same recording under a
different title.
"""
import csv
import json
import sys

FEATURES = [
    "danceability", "energy", "loudness", "speechiness", "acousticness",
    "instrumentalness", "liveness", "valence", "tempo",
]
INDIAN_GENRES = {"indian", "pop-film"}
LIMIT = 15000


def main(src, dst):
    by_id = {}
    with open(src, encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            name, artists = r["track_name"].strip(), r["artists"].strip()
            if not name or not artists:
                continue
            try:
                values = [float(r[k]) for k in FEATURES]
                popularity = int(r["popularity"])
            except ValueError:
                continue
            if values[8] <= 0:  # tempo 0 means Spotify could not analyse the track
                continue
            genre = r["track_genre"]
            row = by_id.get(r["track_id"])
            if row is None:
                by_id[r["track_id"]] = {
                    "id": r["track_id"], "name": name,
                    "artists": artists.replace(";", ", "),
                    "album": r["album_name"].strip(), "genre": genre,
                    "popularity": popularity, "indian": genre in INDIAN_GENRES,
                    "values": values,
                }
            elif genre in INDIAN_GENRES:
                row["indian"] = True
                row["genre"] = genre

    best = {}
    for row in by_id.values():
        key = (row["name"].lower(), row["artists"].lower())
        if key not in best or row["popularity"] > best[key]["popularity"]:
            if key in best and best[key]["indian"]:
                row["indian"] = True
            best[key] = row
        elif row["indian"]:
            best[key]["indian"] = True

    rows = sorted(best.values(), key=lambda r: (-r["popularity"], r["name"]))
    indian = [r for r in rows if r["indian"]]
    others = [r for r in rows if not r["indian"]][: max(0, LIMIT - len(indian))]
    library = sorted(indian + others, key=lambda r: (-r["popularity"], r["name"]))

    with open(dst, "w", encoding="utf-8") as out:
        out.write('{"features":' + json.dumps(FEATURES) + ',"songs":[\n')
        out.write(",\n".join(
            json.dumps([r["id"], r["name"], r["artists"], r["album"], r["genre"],
                        r["popularity"], 1 if r["indian"] else 0]
                       + [round(v, 4) for v in r["values"]],
                       ensure_ascii=False, separators=(",", ":"))
            for r in library))
        out.write("\n]}\n")
    print(f"wrote {len(library)} songs ({len(indian)} Indian) to {dst}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
