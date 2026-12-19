import Link from "next/link";
import Cover from "@/components/Cover";
import type { Ranked } from "@/lib/listening";
import { artistHref, formatListening, plural, trackHref } from "@/lib/format";

export default function RankedList({
  title,
  kind,
  items,
  covers,
  start = 1,
  hideArtist = false,
}: {
  title: string;
  kind: "artist" | "track" | "album";
  items: Ranked[];
  covers: Map<string, string>;
  start?: number;
  hideArtist?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <div className="min-w-0">
      <h3>{title}</h3>
      <ol className="ranked" start={start}>
        {items.map((item, i) => (
          <li key={item.key}>
            <span className="mono muted">{start + i}</span>
            <Cover url={covers.get(item.trackId ?? "")} sizes="40px" />
            <span className="min-w-0">
              <span className="name">
                {kind === "artist" ? (
                  <Link href={artistHref(item.artistKey)} prefetch={false}>{item.name}</Link>
                ) : kind === "track" && item.trackId ? (
                  <a href={trackHref(item.trackId)} target="_blank" rel="noopener noreferrer">{item.name}</a>
                ) : (
                  item.name
                )}
              </span>
              {kind !== "artist" && !hideArtist && (
                <span className="sub">
                  <Link href={artistHref(item.artistKey)} prefetch={false}>{item.artist}</Link>
                </span>
              )}
            </span>
            <span className="mono" title={plural(item.plays, "écoute")}>{formatListening(item.ms)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
