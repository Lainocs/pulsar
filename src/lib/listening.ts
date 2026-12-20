import { getDb } from "./db";
import { addDays, parisDay, parisParts } from "./paris";

/**
 * Every number on the site comes from here: the plays table is read once,
 * kept in memory, and read again only when a play was added or removed.
 */
export interface Play {
  playedAt: string;
  day: string; // Paris calendar day, YYYY-MM-DD
  hour: number; // Paris hour
  ms: number;
  trackId: string | null;
  track: string;
  artist: string;
  artistKey: string;
  album: string | null;
}

export interface Ranked {
  key: string;
  name: string;
  artist: string; // same as name for an artist
  artistKey: string;
  ms: number;
  plays: number;
  trackId: string | null; // most played track, used for the cover and the link
}

export interface Summary {
  ms: number;
  plays: number;
  tracks: number;
  artists: number;
}

// Spotify only counts a stream after 30 seconds. Below that it's a skip.
const MIN_LISTEN_MS = 30_000;

export const artistKeyOf = (name: string) => name.trim().toLowerCase();

interface History {
  version: string;
  plays: Play[];
  firstDayOf: Map<string, string>; // artistKey -> day of the first play
  albumOf: Map<string, string>; // track id -> key of its album
}

let current: History | null = null;
let loading: { version: string; value: Promise<History> } | null = null;

async function load(version: string): Promise<History> {
  const db = await getDb();
  const { rows } = await db.execute(
    // Up to the end of the import, the import is the only source: the poller
    // always reads the last 50 plays, so after an import it records some of
    // them a second time. The extra second is because the import's timestamps
    // are rounded down.
    `SELECT played_at, track_id, track_name, artist_name, album_name, ms_played, source FROM plays
     WHERE source != 'poll' OR played_at > COALESCE(
       (SELECT strftime('%Y-%m-%dT%H:%M:%fZ', MAX(played_at), '+1 second') FROM plays WHERE source = 'import'), '')
     ORDER BY played_at`
  );

  const plays: Play[] = [];
  const firstDayOf = new Map<string, string>();
  const albumOf = new Map<string, string>();
  const spelling = new Map<string, string>();
  let previousEnd = -Infinity;

  for (const row of rows) {
    const playedAt = row.played_at as string;
    const end = Date.parse(playedAt);
    // Imported plays carry the real listened time. Polled ones only the full
    // track length, but played_at is when a play ended, so it can't have lasted
    // longer than the time since the previous one ended. Without this, 33 skips
    // of one song made it the top track.
    const stored = Number(row.ms_played);
    const ms = row.source === "poll" ? Math.min(stored, end - previousEnd) : stored;
    previousEnd = end;
    if (ms < MIN_LISTEN_MS) continue;

    const artist = row.artist_name as string;
    const artistKey = artistKeyOf(artist);
    const { day, hour } = parisParts(end - ms);
    if (!firstDayOf.has(artistKey)) firstDayOf.set(artistKey, day);
    spelling.set(artistKey, artist);
    if (row.track_id && row.album_name) {
      albumOf.set(row.track_id as string, `${artistKey}\n${(row.album_name as string).toLowerCase()}`);
    }
    plays.push({
      playedAt,
      day,
      hour,
      ms,
      trackId: row.track_id as string | null,
      track: row.track_name as string,
      artist,
      artistKey,
      album: row.album_name as string | null,
    });
  }
  // "Lisa" and "LISA" are the same artist: keep the latest spelling.
  for (const play of plays) play.artist = spelling.get(play.artistKey)!;

  return { version, plays, firstDayOf, albumOf };
}

export async function getHistory(): Promise<History> {
  const db = await getDb();
  const { rows } = await db.execute(`SELECT COUNT(*) AS n, MAX(id) AS last FROM plays`);
  const version = `${rows[0]?.n}:${rows[0]?.last}`;
  if (current?.version === version) return current;
  if (loading?.version === version) return loading.value;

  const entry = { version, value: load(version) };
  loading = entry;
  try {
    current = await entry.value;
    return current;
  } finally {
    if (loading === entry) loading = null;
  }
}

export function between(plays: Play[], from: string, to: string): Play[] {
  return plays.filter((p) => p.day >= from && p.day <= to);
}

export function summarize(plays: Play[]): Summary {
  const tracks = new Set<string>();
  const artists = new Set<string>();
  let ms = 0;
  for (const p of plays) {
    ms += p.ms;
    artists.add(p.artistKey);
    tracks.add(`${p.artistKey}\n${p.track.toLowerCase()}`);
  }
  return { ms, plays: plays.length, tracks: tracks.size, artists: artists.size };
}

export function rank(plays: Play[], by: "artist" | "track" | "album", limit = Infinity): Ranked[] {
  const groups = new Map<string, Ranked & { perTrack: Map<string, number> }>();
  for (const p of plays) {
    const name = p[by];
    if (!name) continue;
    const key = by === "artist" ? p.artistKey : `${p.artistKey}\n${name.toLowerCase()}`;
    let g = groups.get(key);
    if (!g) {
      g = { key, name, artist: p.artist, artistKey: p.artistKey, ms: 0, plays: 0, trackId: null, perTrack: new Map() };
      groups.set(key, g);
    }
    g.ms += p.ms;
    g.plays++;
    if (p.trackId) g.perTrack.set(p.trackId, (g.perTrack.get(p.trackId) ?? 0) + p.ms);
  }
  return [...groups.values()]
    .sort((a, b) => b.ms - a.ms)
    .slice(0, limit)
    .map(({ perTrack, ...g }) => {
      let best = 0;
      for (const [id, ms] of perTrack) if (ms > best) [g.trackId, best] = [id, ms];
      return g;
    });
}

/** Milliseconds per bucket ("2026-12-18", "2026-12", "2026"…). */
export function sumBy<K>(plays: Play[], keyOf: (p: Play) => K): Map<K, number> {
  const sums = new Map<K, number>();
  for (const p of plays) sums.set(keyOf(p), (sums.get(keyOf(p)) ?? 0) + p.ms);
  return sums;
}

/* ---------- periods ---------- */

export interface Period {
  slug: string;
  label: string;
  from: string;
  to: string;
  kind: "all" | "year" | "rolling";
}

const ROLLING = [
  { slug: "4-semaines", label: "4 semaines", days: 28 },
  { slug: "6-mois", label: "6 mois", days: 182 },
  { slug: "12-mois", label: "12 mois", days: 365 },
];

/** The first one is the default. Years without a single play are left out. */
export function listPeriods(plays: Play[]): Period[] {
  const today = parisDay(Date.now());
  const years = [...new Set(plays.map((p) => p.day.slice(0, 4)))].sort().reverse();
  return [
    { slug: "tout", label: "tout", from: plays[0]?.day ?? today, to: today, kind: "all" },
    ...ROLLING.map(({ slug, label, days }) => ({
      slug,
      label,
      from: addDays(today, 1 - days),
      to: today,
      kind: "rolling" as const,
    })),
    ...years.map((year) => ({
      slug: year,
      label: year,
      from: `${year}-01-01`,
      to: `${year}-12-31`,
      kind: "year" as const,
    })),
  ];
}
