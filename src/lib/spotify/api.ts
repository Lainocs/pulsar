import { getCovers } from "../covers";
import { getHistory } from "../listening";
import { trackHref } from "../format";
import { getAccessToken } from "./token";
import type { CurrentlyPlaying, SpotifyTrack } from "./types";

const API_BASE = "https://api.spotify.com/v1";

// After a 429 that endpoint isn't called until Retry-After has passed. Capped:
// Spotify announces up to half a day, and one try per hour costs nothing.
// The pause is per endpoint: Spotify's quota rejects some endpoints while
// others keep answering (currently-playing went through while every top/
// library call got a 429), so one refusal must not silence the live track.
const MAX_PAUSE_SECONDS = 3600;
const pausedUntil = new Map<string, number>();
const endpointOf = (path: string) => path.split("?")[0];

async function spotifyFetch<T>(
  path: string
): Promise<T | null> {
  if (Date.now() < (pausedUntil.get(endpointOf(path)) ?? 0)) {
    throw new Error(`Spotify API ${path} skipped: paused after a 429`);
  }

  const accessToken = await getAccessToken();

  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });

  if (res.status === 204) return null; // e.g. nothing currently playing
  if (res.status === 429) {
    const retryAfter = Number(res.headers.get("retry-after")) || 60;
    pausedUntil.set(endpointOf(path), Date.now() + Math.min(retryAfter, MAX_PAUSE_SECONDS) * 1000);
    console.warn(`[spotify] 429 on ${path}, Retry-After ${retryAfter}s`);
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Spotify API ${path} failed (${res.status}): ${body}`);
  }
  return (await res.json()) as T;
}

function pickImage(images: { url: string }[] | undefined): string | null {
  return images && images.length > 0 ? images[0].url : null;
}

// One answer shared by all visitors, so the number of open tabs does not change
// the number of Spotify calls. Kept longer when nothing is playing.
const LIVE_TTL_MS = 30_000;
const IDLE_TTL_MS = 60_000;
let shared: { expiresAt: number; value: Promise<CurrentlyPlaying> } | null = null;

export function getNowPlaying(): Promise<CurrentlyPlaying> {
  if (shared && Date.now() < shared.expiresAt) return shared.value;

  const entry = { expiresAt: Date.now() + LIVE_TTL_MS, value: fetchNowPlaying() };
  shared = entry;
  entry.value.then(
    (data) => {
      if (!data.isPlaying) entry.expiresAt = Date.now() + IDLE_TTL_MS;
    },
    () => {
      if (shared === entry) shared = null;
    }
  );
  return entry.value;
}

async function fetchNowPlaying(): Promise<CurrentlyPlaying> {
  const current = await spotifyFetch<{
    is_playing: boolean;
    progress_ms: number | null;
    item: SpotifyTrack | null;
  }>("/me/player/currently-playing");

  if (current?.item) {
    return {
      isPlaying: current.is_playing,
      isLive: true,
      progressMs: current.progress_ms ?? 0,
      track: {
        id: current.item.id,
        name: current.item.name,
        artists: current.item.artists.map((a) => a.name).join(", "),
        albumName: current.item.album.name,
        albumImage: pickImage(current.item.album.images),
        durationMs: current.item.duration_ms,
        url: current.item.external_urls.spotify,
      },
    };
  }

  // Nothing playing right now: show the last played track instead. If Spotify
  // refuses that call, our own history knows it too, up to 30 minutes late.
  const recent = await spotifyFetch<{
    items: { played_at: string; track: SpotifyTrack }[];
  }>("/me/player/recently-played?limit=1").catch(() => null);

  const last = recent?.items?.[0];
  if (!last) return getLastRecorded();

  return {
    isPlaying: false,
    isLive: false,
    progressMs: 0,
    playedAt: last.played_at,
    track: {
      id: last.track.id,
      name: last.track.name,
      artists: last.track.artists.map((a) => a.name).join(", "),
      albumName: last.track.album.name,
      albumImage: pickImage(last.track.album.images),
      durationMs: last.track.duration_ms,
      url: last.track.external_urls.spotify,
    },
  };
}

/** The last play in our own history, for when Spotify doesn't answer. */
export async function getLastRecorded(): Promise<CurrentlyPlaying> {
  const last = (await getHistory()).plays.at(-1);
  const base = { isPlaying: false, isLive: false, progressMs: 0 };
  if (!last) return { ...base, track: null };
  const covers = await getCovers([last.trackId]);
  return {
    ...base,
    playedAt: last.playedAt,
    track: {
      id: last.trackId ?? "",
      name: last.track,
      artists: last.artist,
      albumName: last.album ?? "",
      albumImage: (last.trackId && covers.get(last.trackId)) || null,
      durationMs: last.ms,
      url: last.trackId ? trackHref(last.trackId) : "https://open.spotify.com",
    },
  };
}

export interface RecentPlay {
  playedAt: string;
  track: SpotifyTrack;
}

export async function getRecentlyPlayed(limit = 50): Promise<RecentPlay[]> {
  const data = await spotifyFetch<{ items: { played_at: string; track: SpotifyTrack }[] }>(
    `/me/player/recently-played?limit=${limit}`
  );
  return (data?.items ?? []).map((item) => ({ playedAt: item.played_at, track: item.track }));
}
