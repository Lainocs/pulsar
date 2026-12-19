import Link from "next/link";
import Bars, { type Bar } from "@/components/Bars";
import Cover from "@/components/Cover";
import HeatmapCalendar from "@/components/HeatmapCalendar";
import PeriodNav from "@/components/PeriodNav";
import RankedList from "@/components/RankedList";
import { getCovers } from "@/lib/covers";
import { artistHref, formatDay, formatListening, formatNumber, plural } from "@/lib/format";
import { between, rank, sumBy, summarize, type Period, type Play } from "@/lib/listening";
import { addDays, parisDay } from "@/lib/paris";

const FEATURED = 4;
const LIST = 10;
const HOURS = Array.from({ length: 24 }, (_, h) => h);

export const periodHref = (slug: string) => (slug === "tout" ? "/" : `/?periode=${slug}`);

function biggest(sums: Map<string, number>): [string, number] {
  return [...sums].reduce((a, b) => (b[1] > a[1] ? b : a), ["", 0]);
}

function intro(period: Period): React.ReactNode {
  if (period.kind === "all") {
    return <>Tout ce que j&apos;ai écouté depuis le {formatDay(period.from)}, compté en temps réel d&apos;écoute.</>;
  }
  if (period.kind === "year") return <>Mon année {period.label}, comptée en temps réel d&apos;écoute.</>;
  return <>Du {formatDay(period.from)} à aujourd&apos;hui, compté en temps réel d&apos;écoute.</>;
}

export default async function Listening({
  all,
  firstDayOf,
  periods,
  period,
}: {
  all: Play[];
  firstDayOf: Map<string, string>;
  periods: Period[];
  period: Period;
}) {
  const plays = between(all, period.from, period.to);
  const nav = (
    <PeriodNav
      periods={periods.map(({ slug, label, kind }) => ({ slug, label, kind, href: periodHref(slug) }))}
      active={period.slug}
    />
  );

  if (plays.length === 0) {
    return (
      <section id="ecoutes" className="block">
        <h2>Ce que j&apos;ai écouté</h2>
        {nav}
        <p className="lede">Rien sur cette période.</p>
      </section>
    );
  }

  const summary = summarize(plays);
  const artists = rank(plays, "artist", FEATURED + LIST);
  const tracks = rank(plays, "track", LIST);
  const albums = rank(plays, "album", LIST);
  const covers = await getCovers([...artists, ...tracks, ...albums].map((r) => r.trackId));

  const newArtists = [...new Set(plays.map((p) => p.artistKey))].filter(
    (key) => firstDayOf.get(key)! >= period.from
  ).length;

  return (
    <section id="ecoutes" className="block">
      <h2>Ce que j&apos;ai écouté</h2>
      {nav}
      <p className="lede">{intro(period)}</p>

      <div className="figures">
        <Figure value={formatListening(summary.ms)}>
          {summary.ms >= 48 * 3_600_000
            ? `soit ${plural(Math.round(summary.ms / 86_400_000), "jour")} sans s'arrêter`
            : `sur ${plural(new Set(plays.map((p) => p.day)).size, "jour")}`}
        </Figure>
        <Figure value={formatNumber(summary.tracks)}>
          morceaux différents, en {plural(summary.plays, "écoute")}
        </Figure>
        <Figure value={formatNumber(summary.artists)}>
          {period.kind === "all" || newArtists === summary.artists
            ? "artistes"
            : `artistes, dont ${plural(newArtists, "nouveau", "nouveaux")}`}
        </Figure>
      </div>

      <Timeline plays={plays} period={period} />

      <h3 className="mt-14">Artistes</h3>
      <ol className="featured">
        {artists.slice(0, FEATURED).map((a, i) => (
          <li key={a.key}>
            <Link href={artistHref(a.key)} prefetch={false}>
              <Cover url={covers.get(a.trackId ?? "")} sizes="(min-width: 720px) 210px, 45vw" />
              <span className="featured-name">{a.name}</span>
            </Link>
            <span className="mono muted">
              {i + 1}. {formatListening(a.ms)}
            </span>
          </li>
        ))}
      </ol>

      <div className="lists">
        <RankedList title="Artistes, la suite" kind="artist" items={artists.slice(FEATURED)} covers={covers} start={FEATURED + 1} />
        <RankedList title="Morceaux" kind="track" items={tracks} covers={covers} />
        <RankedList title="Albums" kind="album" items={albums} covers={covers} />
      </div>

      <Clock plays={plays} />
    </section>
  );
}

function Figure({ value, children }: { value: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="figure">{value}</div>
      <div className="muted text-[0.95rem] mt-1">{children}</div>
    </div>
  );
}

/** Months for the whole history, days for a month, a calendar in between. */
function Timeline({ plays, period }: { plays: Play[]; period: Period }) {
  if (period.kind === "all") {
    const perMonth = sumBy(plays, (p) => p.day.slice(0, 7));
    const [bestMonth, bestMs] = biggest(perMonth);
    const month = (m: string) => formatDay(`${m}-01`, { month: "long", year: "numeric" });
    const bars: Bar[] = [];
    for (let m = period.from.slice(0, 7); m <= period.to.slice(0, 7); m = addDays(`${m}-01`, 31).slice(0, 7)) {
      const ms = perMonth.get(m) ?? 0;
      bars.push({
        key: m,
        ms,
        title: `${month(m)} : ${ms ? formatListening(ms) : "rien"}`,
        tick: m.endsWith("-01") ? m.slice(0, 4) : undefined,
      });
    }
    const caption = `Mois par mois. Le plus chargé : ${month(bestMonth)}, ${formatListening(bestMs)}. Les trous sont des mois absents de l'export de Spotify.`;
    return (
      <figure className="chart">
        <Bars bars={bars} label={caption} />
        <figcaption>{caption}</figcaption>
      </figure>
    );
  }

  const perDay = sumBy(plays, (p) => p.day);
  const [bestDay, bestMs] = biggest(perDay);
  const last = [period.to, parisDay(Date.now())].sort()[0];
  const caption = `Jour par jour. Le plus chargé : le ${formatDay(bestDay, { weekday: "long", day: "numeric", month: "long" })}, ${formatListening(bestMs)}.`;

  if (period.slug === "4-semaines") {
    const bars: Bar[] = [];
    for (let day = period.from, i = 0; day <= last; day = addDays(day, 1), i++) {
      const ms = perDay.get(day) ?? 0;
      bars.push({
        key: day,
        ms,
        title: `${formatDay(day, { weekday: "long", day: "numeric", month: "long" })} : ${ms ? formatListening(ms) : "rien"}`,
        tick: i % 7 === 0 ? formatDay(day, { day: "numeric", month: "short" }) : undefined,
      });
    }
    return (
      <figure className="chart">
        <Bars bars={bars} label={caption} />
        <figcaption>{caption}</figcaption>
      </figure>
    );
  }

  return (
    <figure className="chart">
      <HeatmapCalendar perDay={perDay} from={period.from} to={last} label={caption} />
      <figcaption>{caption} Plus c&apos;est rouge, plus j&apos;ai écouté.</figcaption>
    </figure>
  );
}

function Clock({ plays }: { plays: Play[] }) {
  const perHour = sumBy(plays, (p) => p.hour);
  const total = plays.reduce((sum, p) => sum + p.ms, 0);
  const peak = HOURS.reduce((a, b) => ((perHour.get(b) ?? 0) > (perHour.get(a) ?? 0) ? b : a));
  const share = (ms: number) => `${Math.round((ms / total) * 100)} %`;
  const night = [0, 1, 2, 3, 4, 5].reduce((sum, h) => sum + (perHour.get(h) ?? 0), 0);
  const caption = `Le pic est entre ${peak} h et ${(peak + 1) % 24} h. Entre minuit et 6 h : ${share(night)} du total.`;
  return (
    <figure className="chart mt-14">
      <h3>À quelle heure</h3>
      <Bars
        height={90}
        label={caption}
        bars={HOURS.map((h) => ({
          key: String(h),
          ms: perHour.get(h) ?? 0,
          title: `${h} h : ${share(perHour.get(h) ?? 0)}`,
          tick: h % 6 === 0 ? `${h} h` : undefined,
        }))}
      />
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
