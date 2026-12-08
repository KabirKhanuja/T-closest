/**
 * Spotify's embedded player for one track. Plays a preview for visitors who
 * are not logged in to Spotify, the full track for those who are.
 * Needs an internet connection. Renders an 80px (compact) or 152px player.
 */
export default function SpotifyPlayer({
  spotifyId,
  title,
  size = "compact",
}: {
  spotifyId: string;
  /** Used for the frame's accessible name, for example the song title. */
  title: string;
  size?: "compact" | "large";
}) {
  const height = size === "compact" ? 80 : 152;
  return (
    <iframe
      src={`https://open.spotify.com/embed/track/${encodeURIComponent(spotifyId)}?utm_source=generator`}
      title={`Spotify player: ${title}`}
      width="100%"
      height={height}
      loading="lazy"
      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
      style={{ border: 0, borderRadius: 12, display: "block", background: "var(--wash)" }}
    />
  );
}
