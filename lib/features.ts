/**
 * The nine dimensions. Each song is a point whose coordinates are these
 * audio features, as published by Spotify for every track.
 * Safe to import from both server and client code.
 */
export type FeatureKey =
  | "danceability"
  | "energy"
  | "loudness"
  | "speechiness"
  | "acousticness"
  | "instrumentalness"
  | "liveness"
  | "valence"
  | "tempo";

export interface FeatureInfo {
  key: FeatureKey;
  label: string;
  /** Unit shown after raw values. Empty for 0 to 1 scores. */
  unit: string;
  /** One plain sentence: what the number measures. */
  description: string;
  /** What a low and a high value sound like. */
  low: string;
  high: string;
  /** Decimal places for raw values. */
  digits: number;
}

export const FEATURES: readonly FeatureInfo[] = [
  {
    key: "danceability",
    label: "Danceability",
    unit: "",
    description: "How easy the track is to dance to, judged from how steady the rhythm is and how strong the beat feels.",
    low: "loose, free rhythm",
    high: "steady, strong beat",
    digits: 2,
  },
  {
    key: "energy",
    label: "Energy",
    unit: "",
    description: "How intense and active the track feels. Fast, loud, busy tracks score high.",
    low: "calm and soft",
    high: "loud and driving",
    digits: 2,
  },
  {
    key: "loudness",
    label: "Loudness",
    unit: "dB",
    description: "The average volume of the whole track in decibels. Values are negative, and closer to zero means louder.",
    low: "quiet recording",
    high: "loud recording",
    digits: 1,
  },
  {
    key: "speechiness",
    label: "Speechiness",
    unit: "",
    description: "How much of the track is spoken words. Rap sits in the middle, and pure speech scores highest.",
    low: "sung or instrumental",
    high: "mostly spoken",
    digits: 2,
  },
  {
    key: "acousticness",
    label: "Acousticness",
    unit: "",
    description: "How likely the track is made with acoustic instruments instead of electronic ones.",
    low: "electronic, produced",
    high: "acoustic instruments",
    digits: 2,
  },
  {
    key: "instrumentalness",
    label: "Instrumentalness",
    unit: "",
    description: "How likely the track has no vocals at all.",
    low: "has singing",
    high: "no vocals",
    digits: 2,
  },
  {
    key: "liveness",
    label: "Liveness",
    unit: "",
    description: "How likely the track was recorded in front of an audience.",
    low: "studio recording",
    high: "live performance",
    digits: 2,
  },
  {
    key: "valence",
    label: "Mood (valence)",
    unit: "",
    description: "How positive the music sounds. High is happy and cheerful, low is sad or tense.",
    low: "sad, tense",
    high: "happy, bright",
    digits: 2,
  },
  {
    key: "tempo",
    label: "Tempo",
    unit: "BPM",
    description: "The speed of the beat in beats per minute.",
    low: "slow",
    high: "fast",
    digits: 0,
  },
] as const;

export const FEATURE_KEYS: readonly FeatureKey[] = FEATURES.map((f) => f.key);
export const FEATURE_COUNT = FEATURES.length;

export function featureIndex(key: string): number {
  return FEATURE_KEYS.indexOf(key as FeatureKey);
}

/** Format a raw feature value for display, for example "118 BPM" or "0.72". */
export function formatFeature(featureIdx: number, raw: number): string {
  const f = FEATURES[featureIdx];
  const text = raw.toFixed(f.digits);
  return f.unit ? `${text} ${f.unit}` : text;
}

/**
 * Similarity as a percentage-ready fraction in [0, 1].
 * Every coordinate is scaled to [0, 1], so the largest possible distance
 * between two points in K dimensions is sqrt(K). Identical songs score 1.
 */
export function similarityFromDistance(distance: number, K: number): number {
  if (K <= 0) return 0;
  return Math.max(0, Math.min(1, 1 - distance / Math.sqrt(K)));
}
