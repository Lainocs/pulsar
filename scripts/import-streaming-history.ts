/**
 * Imports Spotify's "Extended streaming history" export into the listening
 * history database.
 *
 * Getting the export: spotify.com/account/privacy, tick "Extended streaming
 * history" (the basic export has no per-play data), confirm the request in
 * the email Spotify sends, then wait for the "ready to download" email. The
 * link only works for 14 days.
 *
 * Usage:
 *   npm run import:history -- ./export-folder --dry-run   # look, write nothing
 *   npm run import:history -- ./export-folder             # import
 *
 * The export is better than what the poller records (real listened time per
 * play instead of the full track length), so inside the period the export
 * covers, the polled plays are replaced by the export's. Polled plays after
 * the export's last play are kept. Safe to re-run with the same or a newer
 * export.
 *
 * Writes to TURSO_DATABASE_URL when set (from the environment or .env.local),
 * otherwise to the local file ./data/pulsar.db. The target is printed first.
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });

import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { getDb } from "../src/lib/db";
import { recordPlays, type PlayRecord } from "../src/lib/history";

interface RawStreamEntry {
  ts: string;
  ms_played: number;
  master_metadata_track_name: string | null;
  master_metadata_album_artist_name: string | null;
  master_metadata_album_album_name: string | null;
  spotify_track_uri: string | null;
}

const BATCH_SIZE = 500;
// Spotify itself only counts a stream after 30 seconds. Shorter plays are
// skips: they would add play counts and "listening days" for almost no time.
const MIN_MS_PLAYED = 30_000;

async function findHistoryFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await findHistoryFiles(full)));
    } else if (/^Streaming_History_Audio_.*\.json$/i.test(entry.name)) {
      files.push(full);
    }
  }
  return files.sort();
}

function trackIdFromUri(uri: string): string | null {
  return uri.split(":").at(-1) || null;
}

function describeTarget(): string {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) return "local file ./data/pulsar.db";
  try {
    return `Turso ${new URL(url.replace(/^libsql:/, "https:")).host}`;
  } catch {
    return "Turso (TURSO_DATABASE_URL)";
  }
}

async function readExport(files: string[]) {
  const plays: PlayRecord[] = [];
  let raw = 0;
  let notMusic = 0;
  let tooShort = 0;

  for (const file of files) {
    const entries = JSON.parse(await readFile(file, "utf-8")) as RawStreamEntry[];
    raw += entries.length;
    for (const entry of entries) {
      if (!entry.master_metadata_track_name || !entry.spotify_track_uri) {
        notMusic++; // podcast, video or local file
        continue;
      }
      if (entry.ms_played < MIN_MS_PLAYED) {
        tooShort++;
        continue;
      }
      plays.push({
        // Same format as polled plays ("…T07:17:43.000Z"), so string
        // comparison and the unique constraint behave the same for both.
        playedAt: new Date(entry.ts).toISOString(),
        trackId: trackIdFromUri(entry.spotify_track_uri),
        trackName: entry.master_metadata_track_name,
        artistName: entry.master_metadata_album_artist_name ?? "Unknown",
        albumName: entry.master_metadata_album_album_name,
        durationMs: entry.ms_played, // the export has no track length
        msPlayed: entry.ms_played, // real listened time
        source: "import",
      });
    }
  }

  plays.sort((a, b) => a.playedAt.localeCompare(b.playedAt));
  return { plays, raw, notMusic, tooShort };
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const dir = args.find((a) => !a.startsWith("--"));

  if (!dir) {
    console.error("Usage: npm run import:history -- ./export-folder [--dry-run]");
    process.exit(1);
  }
  if (!(await stat(dir).catch(() => null))?.isDirectory()) {
    console.error(`Not a folder: ${dir}`);
    process.exit(1);
  }

  const files = await findHistoryFiles(dir);
  if (files.length === 0) {
    console.error(`No Streaming_History_Audio_*.json under ${dir}`);
    process.exit(1);
  }

  const { plays, raw, notMusic, tooShort } = await readExport(files);
  if (plays.length === 0) {
    console.error("No music plays in this export, nothing to do.");
    process.exit(1);
  }
  const from = plays[0].playedAt;
  const to = plays[plays.length - 1].playedAt;

  // The export rounds down to the second, polled plays keep milliseconds:
  // without the extra second the export's last play would stay in twice.
  const until = new Date(Date.parse(to) + 1000).toISOString();

  const db = await getDb();
  const window = { sql: "FROM plays WHERE source = 'poll' AND played_at >= ? AND played_at < ?", args: [from, until] };
  const polled = await db.execute({ sql: `SELECT COUNT(*) AS n ${window.sql}`, args: window.args });
  const pollCount = Number(polled.rows[0]?.n ?? 0);

  console.log(`Target:        ${describeTarget()}`);
  console.log(`Files:         ${files.length}`);
  console.log(`Entries:       ${raw} (${notMusic} podcasts/videos, ${tooShort} under 30 s, skipped)`);
  console.log(`Music plays:   ${plays.length}, from ${from.slice(0, 10)} to ${to.slice(0, 10)}`);
  console.log(`Polled plays in that period, to be replaced: ${pollCount}`);

  if (dryRun) {
    console.log("\nDry run: nothing written.");
    return;
  }

  // Insert first, delete after: if the import stops halfway, the worst case
  // is a few double-counted days until it is run again, never lost plays.
  let inserted = 0;
  for (let i = 0; i < plays.length; i += BATCH_SIZE) {
    inserted += (await recordPlays(plays.slice(i, i + BATCH_SIZE))).inserted;
    process.stdout.write(`\rInserting… ${Math.min(i + BATCH_SIZE, plays.length)}/${plays.length}`);
  }
  const deleted = await db.execute({ sql: `DELETE ${window.sql}`, args: window.args });

  console.log(`\n\nDone: ${inserted} new plays, ${deleted.rowsAffected} polled plays replaced.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
