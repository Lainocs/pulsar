export interface SpotifyImage {
  url: string;
  width: number | null;
  height: number | null;
}

export interface SpotifyAlbum {
  name: string;
  images: SpotifyImage[];
}

export interface SpotifyTrack {
  id: string;
  name: string;
  artists: { name: string; id: string }[];
  album: SpotifyAlbum;
  duration_ms: number;
  external_urls: { spotify: string };
}

export interface CurrentlyPlaying {
  isPlaying: boolean;
  isLive: boolean; // false when this is a fallback "recently played" item
  progressMs: number;
  track: {
    id: string;
    name: string;
    artists: string;
    albumName: string;
    albumImage: string | null;
    durationMs: number;
    url: string;
  } | null;
  playedAt?: string; // present when isLive is false
}
