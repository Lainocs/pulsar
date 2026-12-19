export interface Bar {
  key: string;
  ms: number;
  title: string; // shown on hover
  tick?: string; // printed under the bar
}

/** Plain bar chart. `label` says in words what the picture shows. */
export default function Bars({ bars, label, height = 120 }: { bars: Bar[]; label: string; height?: number }) {
  const max = Math.max(1, ...bars.map((b) => b.ms));
  return (
    <div className="bars" role="img" aria-label={label}>
      {bars.map((b) => (
        <div key={b.key} className="bar-slot" title={b.title}>
          <div className="bar-track" style={{ height }}>
            <div className={b.ms === max ? "is-max" : undefined} style={{ height: `${(b.ms / max) * 100}%` }} />
          </div>
          <span className="tick">{b.tick}</span>
        </div>
      ))}
    </div>
  );
}
