// The server runs in UTC. Days and hours shown on the site are Paris ones,
// otherwise a track played at 00:30 lands on the day before.
const formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

const HOUR = 3_600_000;
// Paris is a whole number of hours from UTC, so one lookup per hour is enough.
const cache = new Map<number, { day: string; hour: number }>();

export function parisParts(time: number): { day: string; hour: number } {
  const slot = Math.floor(time / HOUR);
  const known = cache.get(slot);
  if (known) return known;
  const parts = Object.fromEntries(formatter.formatToParts(slot * HOUR).map((p) => [p.type, p.value]));
  const value = { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
  cache.set(slot, value);
  return value;
}

export const parisDay = (time: number) => parisParts(time).day;

/** Calendar arithmetic on YYYY-MM-DD, done in UTC so no day is 23 h long. */
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 24 * HOUR).toISOString().slice(0, 10);
}
