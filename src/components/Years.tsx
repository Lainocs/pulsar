import Link from "next/link";
import { periodHref } from "@/components/Listening";
import { artistHref, formatListening } from "@/lib/format";
import { between, rank, type Play } from "@/lib/listening";

export default function Years({ plays }: { plays: Play[] }) {
  const first = Number(plays[0].day.slice(0, 4));
  const last = Number(plays[plays.length - 1].day.slice(0, 4));
  const years = Array.from({ length: last - first + 1 }, (_, i) => {
    const year = String(last - i);
    const own = between(plays, `${year}-01-01`, `${year}-12-31`);
    return {
      year,
      ms: own.reduce((sum, p) => sum + p.ms, 0),
      artist: rank(own, "artist", 1)[0],
      track: rank(own, "track", 1)[0],
    };
  });
  const max = Math.max(...years.map((y) => y.ms));

  return (
    <section id="annees" className="block">
      <h2>Année par année</h2>
      <p className="lede">Ce qui a le plus tourné chaque année.</p>
      <ol className="years">
        {years.map(({ year, ms, artist, track }) => (
          <li key={year}>
            {ms > 0 ? (
              <Link href={`${periodHref(year)}#ecoutes`} prefetch={false} rel="nofollow" className="year">
                {year}
              </Link>
            ) : (
              <span className="year muted">{year}</span>
            )}
            {artist && track ? (
              <span className="min-w-0">
                <Link href={artistHref(artist.key)} prefetch={false} className="year-artist">
                  {artist.name}
                </Link>
                <span className="sub">
                  {track.name}
                  {track.artistKey !== artist.key && `, ${track.artist}`}
                </span>
              </span>
            ) : (
              <span className="muted">Aucune écoute enregistrée.</span>
            )}
            <span className="year-total">
              <span className="mono">{ms > 0 ? formatListening(ms) : "0"}</span>
              <span className="year-bar" aria-hidden>
                <span style={{ width: `${(ms / max) * 100}%` }} />
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
