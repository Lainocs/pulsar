import Frame from "@/components/Frame";
import Listening from "@/components/Listening";
import NowPlaying from "@/components/NowPlaying";
import Recent from "@/components/Recent";
import Years from "@/components/Years";
import { getHistory, listPeriods } from "@/lib/listening";
import { getLastRecorded, getNowPlaying } from "@/lib/spotify/api";

// The live track and the listening history both change between two visits.
export const dynamic = "force-dynamic";

const SPOTIFY_ENV = ["SPOTIFY_CLIENT_ID", "SPOTIFY_CLIENT_SECRET", "SPOTIFY_REFRESH_TOKEN"];

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // Only a missing variable means "not set up". A Spotify failure (429,
  // expired token, outage) still renders the page: the history is ours.
  const missing = SPOTIFY_ENV.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    console.error("[page] missing env:", missing.join(", "));
    return <SetupNotice />;
  }

  const [{ periode }, { plays, firstDayOf }, nowPlaying] = await Promise.all([
    searchParams,
    getHistory(),
    getNowPlaying().catch((err) => {
      console.error("[page] now playing:", err);
      return getLastRecorded();
    }),
  ]);
  const periods = listPeriods(plays);
  const period = periods.find((p) => p.slug === periode) ?? periods[0];

  return (
    <Frame>
      <main>
        <NowPlaying initialData={nowPlaying} />
        {plays.length > 0 ? (
          <>
            <Listening all={plays} firstDayOf={firstDayOf} periods={periods} period={period} />
            <Years plays={plays} />
            <Recent plays={plays} />
          </>
        ) : (
          <section id="ecoutes" className="block">
            <h2>Ce que j&apos;ai écouté</h2>
            <p className="lede">
              Rien d&apos;enregistré pour l&apos;instant. Le relevé tourne toutes les 30 minutes, donc ça
              va se remplir tout seul. Pour avoir l&apos;historique complet d&apos;un coup, il y a{" "}
              <code className="mono">npm run import:history</code> avec l&apos;export Spotify.
            </p>
          </section>
        )}
      </main>
    </Frame>
  );
}

function SetupNotice() {
  return (
    <Frame nav={false}>
      <main className="now">
        <h1 className="now-intro">Pas encore branché.</h1>
        <p className="lede">
          Il manque les variables Spotify (client ID, secret, refresh token). Tout est expliqué dans le{" "}
          <code className="mono">README.md</code> : créer l&apos;app Spotify, remplir{" "}
          <code className="mono">.env.local</code>, puis passer par{" "}
          <code className="mono">/api/auth/login?key=…</code> pour récupérer le refresh token.
        </p>
      </main>
    </Frame>
  );
}
