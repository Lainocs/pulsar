import { getDb } from "./db";
import { getHistory } from "./listening";

/**
 * Album covers come from Spotify's public oEmbed endpoint, which needs no
 * token and doesn't count against the app's API quota. It does refuse bursts,
 * so lookups are few at a time, one per album, and kept in the database.
 */
const LOOKUP_TIMEOUT_MS = 4_000;
const PAGE_WAIT_MS = 2_000;
const MAX_PARALLEL = 4;
const PAUSE_MS = 60_000; // after a refusal
const IMAGE_ID = /\/image\/([0-9a-f]{40})$/;

const pending = new Map<string, Promise<string | null>>();
const waiting: (() => void)[] = [];
let running = 0;
let pausedUntil = 0;

async function inTurn<T>(task: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  else running++;
  try {
    return await task();
  } finally {
    const next = waiting.shift();
    if (next) next(); // hands its slot over
    else running--;
  }
}

async function lookUp(key: string, trackId: string): Promise<string | null> {
  if (Date.now() < pausedUntil) return null;
  const url = `https://open.spotify.com/oembed?url=https://open.spotify.com/track/${encodeURIComponent(trackId)}`;
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) });
  if (res.status === 429) pausedUntil = Date.now() + PAUSE_MS;
  if (!res.ok && res.status !== 404) throw new Error(`oEmbed ${res.status}`);

  const thumbnail = res.ok ? ((await res.json()) as { thumbnail_url?: string }).thumbnail_url : undefined;
  const id = thumbnail?.match(IMAGE_ID)?.[1];
  const cover = id ? `https://i.scdn.co/image/${id}` : null;

  const db = await getDb();
  await db.execute({ sql: `INSERT OR REPLACE INTO covers (album_key, url) VALUES (?, ?)`, args: [key, cover] });
  return cover;
}

function lookUpOnce(key: string, trackId: string): Promise<string | null> {
  let lookup = pending.get(key);
  if (!lookup) {
    lookup = inTurn(() => lookUp(key, trackId))
      .catch((err) => {
        console.warn(`[covers] ${trackId}:`, String(err));
        return null; // not stored, so a later visit tries again
      })
      .finally(() => pending.delete(key));
    pending.set(key, lookup);
  }
  return lookup;
}

/**
 * Cover per track id. Waits a little for the missing ones; those that take
 * longer are still saved and show up on the next visit.
 */
export async function getCovers(trackIds: (string | null)[]): Promise<Map<string, string>> {
  const { albumOf } = await getHistory();
  const trackOf = new Map<string, string>(); // album key -> a track to look it up with
  const keyOf = new Map<string, string>();
  for (const id of trackIds) {
    if (!id) continue;
    const key = albumOf.get(id) ?? id;
    keyOf.set(id, key);
    if (!trackOf.has(key)) trackOf.set(key, id);
  }
  const keys = [...trackOf.keys()];
  if (keys.length === 0) return new Map();

  const db = await getDb();
  const { rows } = await db.execute({
    sql: `SELECT album_key, url FROM covers WHERE album_key IN (${keys.map(() => "?").join(",")})`,
    args: keys,
  });
  const found = new Map(rows.map((r) => [r.album_key as string, r.url as string | null]));

  const lookups = keys
    .filter((key) => !found.has(key))
    .map(async (key) => void found.set(key, await lookUpOnce(key, trackOf.get(key)!)));
  if (lookups.length > 0) {
    await Promise.race([Promise.all(lookups), new Promise((resolve) => setTimeout(resolve, PAGE_WAIT_MS))]);
  }

  const covers = new Map<string, string>();
  for (const [id, key] of keyOf) {
    const url = found.get(key);
    if (url) covers.set(id, url);
  }
  return covers;
}
