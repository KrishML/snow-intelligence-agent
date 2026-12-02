import type { ForecastDay } from "../api/types";

const W = 160;
const H = 48;

/** Inline-SVG forecast: snowfall bars with a max-temperature line over the trip window. */
export function ForecastSparkline({ days }: { days: ForecastDay[] }) {
  if (days.length === 0) return <p className="text-xs text-muted">No forecast data.</p>;

  const step = W / days.length;
  const maxSnow = Math.max(1, ...days.map((d) => d.snowfall_sum_cm ?? 0));
  const temps = days.map((d) => d.temp_max_c).filter((t): t is number => typeof t === "number");
  const lo = Math.min(0, ...temps);
  const hi = Math.max(1, ...temps);
  const y = (t: number) => H - ((t - lo) / (hi - lo)) * (H - 4) - 2;
  const points = days
    .map((d, i) => (typeof d.temp_max_c !== "number" ? null : `${(i * step + step / 2).toFixed(1)},${y(d.temp_max_c).toFixed(1)}`))
    .filter(Boolean)
    .join(" ");
  const summary = days
    .map((d) => `${d.date}: ${d.temp_max_c ?? "?"}°C, ${d.snowfall_sum_cm ?? 0} cm snow`)
    .join("; ");

  return (
    <figure className="flex flex-col gap-1">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Forecast. ${summary}`} className="h-12 w-full max-w-xs">
        {days.map((d, i) => {
          const height = ((d.snowfall_sum_cm ?? 0) / maxSnow) * (H - 4);
          return (
            <rect
              key={d.date}
              data-testid="snow-bar"
              x={i * step + 2}
              y={H - height}
              width={Math.max(step - 4, 1)}
              height={height}
              className="fill-chart-snow"
            />
          );
        })}
        {points && <polyline points={points} fill="none" className="stroke-chart-temp" strokeWidth="1.5" />}
      </svg>
      <figcaption className="text-xs text-muted">
        Bars: snowfall (max {maxSnow} cm) · line: daily max temperature
      </figcaption>
    </figure>
  );
}
