import Link from "next/link";
import Cover from "@/components/Cover";
import { getCovers } from "@/lib/covers";
import { artistHref, timeAgo, trackHref } from "@/lib/format";
import type { Play } from "@/lib/listening";

export default async function Recent({ plays }: { plays: Play[] }) {
  const recent = plays.slice(-10).reverse();
  const covers = await getCovers(recent.map((p) => p.trackId));
  return (
    <section id="derniers" className="block">
      <h2>Les derniers passés</h2>
      <p className="lede">Le relevé se fait toutes les 30 minutes, donc avec un peu de retard.</p>
      <ol className="ranked recent">
        {recent.map((p) => (
          <li key={p.playedAt + p.track}>
            <Cover url={covers.get(p.trackId ?? "")} sizes="40px" />
            <span className="min-w-0">
              <span className="name">
                {p.trackId ? (
                  <a href={trackHref(p.trackId)} target="_blank" rel="noopener noreferrer">{p.track}</a>
                ) : (
                  p.track
                )}
              </span>
              <span className="sub">
                <Link href={artistHref(p.artistKey)} prefetch={false}>{p.artist}</Link>
              </span>
            </span>
            <time className="mono muted" dateTime={p.playedAt}>{timeAgo(p.playedAt)}</time>
          </li>
        ))}
      </ol>
    </section>
  );
}
