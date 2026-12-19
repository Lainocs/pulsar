export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function formatNumber(n: number): string {
  return n.toLocaleString("fr-FR");
}

/** "12 min", "8 h 40", "73 h": minutes stop meaning much after a few hours. */
export function formatListening(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  if (minutes >= 20 * 60) return `${formatNumber(Math.round(minutes / 60))} h`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${String(rest).padStart(2, "0")}` : ""}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${formatNumber(n)} ${n < 2 ? one : many}`;
}

/** Takes a calendar day, YYYY-MM-DD. */
export function formatDay(day: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("fr-FR", { ...options, timeZone: "UTC" }).replace(/^1 /, "1er ");
}

export function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes}\u00a0min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours}\u00a0h`;
  const days = Math.floor(hours / 24);
  return `il y a ${days}\u00a0j`;
}

export const artistHref = (artistKey: string) => `/artiste/${encodeURIComponent(artistKey)}`;
export const trackHref = (trackId: string) => `https://open.spotify.com/track/${trackId}`;
