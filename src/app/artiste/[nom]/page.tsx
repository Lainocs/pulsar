import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import Bars from "@/components/Bars";
import Cover from "@/components/Cover";
import Frame from "@/components/Frame";
import RankedList from "@/components/RankedList";
import { getCovers } from "@/lib/covers";
import { formatDay, formatListening, plural } from "@/lib/format";
import { artistKeyOf, getHistory, rank, sumBy } from "@/lib/listening";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ nom: string }> };

const getArtist = cache(async (nom: string) => {
  let key: string;
  try {
    key = artistKeyOf(decodeURIComponent(nom));
  } catch {
    return null; // malformed URL
  }
  const { plays: all } = await getHistory();
  const plays = all.filter((p) => p.artistKey === key);
  if (plays.length === 0) return null;
  const position = rank(all, "artist").findIndex((a) => a.key === key) + 1;
  return { all, plays, position, name: plays[0].artist };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const artist = await getArtist((await params).nom);
  if (!artist) return { title: "pulsar : jamais entendu" };
  // Thousands of near-empty pages: useful to a visitor, not to a search engine.
  return {
    title: `${artist.name} sur pulsar`,
    description: `Ce que j'ai écouté de ${artist.name}.`,
    alternates: { canonical: null },
    robots: { index: false },
  };
}

export default async function ArtistPage({ params }: Props) {
  const artist = await getArtist((await params).nom);
  if (!artist) notFound();

  const { all, plays, position, name } = artist;
  const ms = plays.reduce((sum, p) => sum + p.ms, 0);
  const first = plays[0];
  const last = plays[plays.length - 1];
  const tracks = rank(plays, "track", 15);
  const albums = rank(plays, "album", 8);
  const covers = await getCovers([...tracks, ...albums].map((r) => r.trackId));

  const perYear = sumBy(plays, (p) => p.day.slice(0, 4));
  const from = Number(all[0].day.slice(0, 4));
  const to = Number(all[all.length - 1].day.slice(0, 4));
  const years = Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
  const best = years.reduce((a, b) => ((perYear.get(b) ?? 0) > (perYear.get(a) ?? 0) ? b : a));
  const caption = `Année par année. La plus chargée : ${best}, ${formatListening(perYear.get(best)!)}.`;

  return (
    <Frame>
      <main>
        <section className="now artist-head">
          <Cover url={covers.get(tracks[0].trackId ?? "")} sizes="160px" />
          <div className="min-w-0">
            <h1 className="now-intro">{name}</h1>
            <p className="lede">
              <strong>{formatListening(ms)}</strong> en {plural(plays.length, "écoute")},{" "}
              {position === 1 ? "mon artiste le plus écouté" : `mon ${position}e artiste le plus écouté`}.{" "}
              {first.day === last.day
                ? `Écouté le ${formatDay(first.day)}.`
                : `La première fois le ${formatDay(first.day)}, la dernière le ${formatDay(last.day)}.`}
            </p>
            <p className="mt-2">
              <a
                href={`https://open.spotify.com/search/${encodeURIComponent(name)}/artists`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Chercher sur Spotify
              </a>
            </p>
          </div>
        </section>

        <section className="block">
          <figure className="chart" style={{ marginTop: 0 }}>
            <Bars
              label={caption}
              bars={years.map((y) => ({
                key: y,
                ms: perYear.get(y) ?? 0,
                title: `${y} : ${perYear.has(y) ? formatListening(perYear.get(y)!) : "rien"}`,
                tick: y,
              }))}
            />
            <figcaption>{caption}</figcaption>
          </figure>
          <div className="lists is-two">
            <RankedList title="Morceaux" kind="track" items={tracks} covers={covers} hideArtist />
            <RankedList title="Albums" kind="album" items={albums} covers={covers} hideArtist />
          </div>
          <p className="mt-10">
            <Link href="/#ecoutes">Retour aux écoutes</Link>
          </p>
        </section>
      </main>
    </Frame>
  );
}
