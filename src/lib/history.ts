import { getDb } from "./db";

export interface PlayRecord {
  playedAt: string; // ISO 8601
  trackId?: string | null;
  trackName: string;
  artistName: string;
  artistId?: string | null;
  albumName?: string | null;
  durationMs: number;
  msPlayed: number; // actual listened duration; falls back to durationMs when unknown
  source: "poll" | "import";
}

export async function recordPlays(plays: PlayRecord[]): Promise<{ inserted: number }> {
  if (plays.length === 0) return { inserted: 0 };
  const db = await getDb();

  let inserted = 0;
  const batch = plays.map((p) => ({
    sql: `INSERT OR IGNORE INTO plays
      (played_at, track_id, track_name, artist_name, artist_id, album_name, duration_ms, ms_played, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      p.playedAt,
      p.trackId ?? null,
      p.trackName,
      p.artistName,
      p.artistId ?? null,
      p.albumName ?? null,
      p.durationMs,
      p.msPlayed,
      p.source,
    ],
  }));

  const results = await db.batch(batch, "write");
  for (const r of results) inserted += r.rowsAffected;
  return { inserted };
}
