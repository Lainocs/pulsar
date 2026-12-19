import { addDays } from "@/lib/paris";
import { formatDay, formatListening } from "@/lib/format";

function shade(ms: number, max: number): string {
  if (ms <= 0) return "var(--faint)";
  // 4 steps, from a light wash of the accent to the full accent
  const pct = [30, 55, 78, 100][Math.min(3, Math.floor((ms / max) * 4))];
  return `color-mix(in srgb, var(--accent) ${pct}%, var(--faint))`;
}

const weekday = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday

export default function HeatmapCalendar({
  perDay,
  from,
  to,
  label,
}: {
  perDay: Map<string, number>;
  from: string;
  to: string;
  label: string;
}) {
  // Cap the scale so one marathon day doesn't wash out everything else.
  const sorted = [...perDay.values()].sort((a, b) => a - b);
  const max = Math.max(1, sorted[Math.floor(sorted.length * 0.95)] ?? 1);

  const months: React.ReactNode[] = [];
  const cells: React.ReactNode[] = [];
  const offset = weekday(from);
  for (let day = from, i = offset; day <= to; day = addDays(day, 1), i++) {
    const column = Math.floor(i / 7) + 1;
    if (day.endsWith("-01")) {
      months.push(
        <span key={`m${day}`} className="month" style={{ gridColumn: column, gridRow: 1 }}>
          {formatDay(day, { month: "short" })}
        </span>
      );
    }
    const ms = perDay.get(day) ?? 0;
    cells.push(
      <span
        key={day}
        className="cell"
        title={`${formatDay(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} : ${ms ? formatListening(ms) : "rien"}`}
        style={{ gridColumn: column, gridRow: (i % 7) + 2, background: shade(ms, max) }}
      />
    );
  }

  return (
    <div className="heatmap" role="img" aria-label={label}>
      <div className="heatmap-grid">{months}{cells}</div>
    </div>
  );
}
