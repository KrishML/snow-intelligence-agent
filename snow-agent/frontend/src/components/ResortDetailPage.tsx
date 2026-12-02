import { Link, useParams } from "react-router-dom";
import { useResortDetail } from "../api/hooks";
import type { ResortDetail } from "../api/types";
import { formatAge, formatUpdated, round1 } from "../lib/format";
import { ErrorBoundary } from "./ErrorBoundary";
import { OfflineBanner } from "./OfflineBanner";
import { WebcamThumb } from "./ResortCard";
import { ForecastSparkline } from "./Sparkline";

const SENTIMENT_STYLE: Record<string, string> = {
  positive: "bg-success-soft text-success-ink",
  negative: "bg-danger-soft text-danger-ink",
};

function ReliabilityByYear({ byYear }: { byYear: ResortDetail["reliability_by_year"] }) {
  const years = Object.entries(byYear).sort(([a], [b]) => a.localeCompare(b));
  if (years.length === 0) return <p className="text-sm text-muted">No historical data for this run.</p>;
  return (
    <ul aria-label="Reliability by year" className="flex flex-col gap-1">
      {years.map(([year, pct]) => (
        <li key={year} className="flex items-center gap-2 text-sm">
          <span className="w-12 text-muted">{year}</span>
          <progress aria-label={`${year} reliability`} className="h-2 flex-1" max={100} value={pct} />
          <span className="w-12 text-right tabular-nums">{round1(pct)}%</span>
        </li>
      ))}
    </ul>
  );
}

function Detail({ detail }: { detail: ResortDetail }) {
  const { resort } = detail;
  const ask = `Plan a trip to ${resort.name}`;
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">{resort.name}</h2>
          <p className="text-sm text-muted">
            {resort.country}
            {resort.region ? ` · ${resort.region}` : ""} · base {resort.altitude_base_m} m
            {resort.altitude_peak_m ? ` · peak ${resort.altitude_peak_m} m` : ""}
            {resort.piste_count ? ` · ${resort.piste_count} pistes` : ""}
            {resort.lift_count ? ` · ${resort.lift_count} lifts` : ""}
          </p>
          <p className="text-sm text-muted">Nearest airports: {resort.nearest_airports.join(", ") || "—"}</p>
        </div>
        {detail.outcome === "ranked" && (
          <Link
            to={`/?ask=${encodeURIComponent(ask)}`}
            className="rounded bg-primary px-3 py-2 text-sm font-medium text-on-primary hover:bg-primary-hover"
          >
            Plan this trip
          </Link>
        )}
      </section>

      <section aria-label="Outcome" className="rounded border border-line bg-surface p-3 text-sm">
        {detail.outcome === "ranked" && (
          <p>
            Ranked <strong>#{detail.rank}</strong> with a score of <strong>{detail.score?.total ?? "—"}</strong> / 100 in the
            latest run.
          </p>
        )}
        {detail.outcome === "excluded" && (
          <p>
            Excluded from the latest run: <strong>{detail.excluded_reason_label}</strong>.
          </p>
        )}
        {detail.outcome === "not_scored" && <p>This resort has not been scored in a completed run yet.</p>}
        {detail.run && <p className="mt-1 text-xs text-muted">Run completed {formatUpdated(detail.run.completed_at)}.</p>}
      </section>

      {detail.outcome !== "not_scored" && (
        <section aria-labelledby="rd-conditions" className="flex flex-col gap-2">
          <h3 id="rd-conditions" className="font-medium">
            Conditions and forecast
          </h3>
          <p className="text-sm">
            Base depth {detail.depth_cm ?? "—"} cm · {round1(detail.temperature_c)}°C ·{" "}
            {detail.forecast_stable === null ? "forecast n/a" : detail.forecast_stable ? "stable forecast" : "unsettled forecast"}
          </p>
          <ForecastSparkline days={detail.forecast_days} />
          {detail.forecast_days.length > 0 && (
            <table className="w-full max-w-md border-collapse text-sm">
              <caption className="sr-only">Daily forecast</caption>
              <thead>
                <tr className="text-left text-muted">
                  <th scope="col" className="py-1">Date</th>
                  <th scope="col">Max °C</th>
                  <th scope="col">Snow cm</th>
                  <th scope="col">Rain mm</th>
                </tr>
              </thead>
              <tbody>
                {detail.forecast_days.map((day) => (
                  <tr key={day.date} className="border-t border-line tabular-nums">
                    <th scope="row" className="py-1 text-left font-normal">{day.date}</th>
                    <td>{day.temp_max_c ?? "—"}</td>
                    <td>{day.snowfall_sum_cm ?? "—"}</td>
                    <td>{day.rain_sum_mm ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      <section aria-labelledby="rd-reliability" className="flex flex-col gap-2">
        <h3 id="rd-reliability" className="font-medium">
          Historical reliability{detail.historical_reliability_pct !== null ? ` (${round1(detail.historical_reliability_pct)}% overall)` : ""}
        </h3>
        <ReliabilityByYear byYear={detail.reliability_by_year} />
      </section>

      <section aria-labelledby="rd-reports" className="flex flex-col gap-2">
        <h3 id="rd-reports" className="font-medium">
          What people are saying
        </h3>
        {detail.qualitative_sources.length === 0 && <p className="text-sm text-muted">No reports for this run.</p>}
        <ul className="flex flex-col gap-2">
          {detail.qualitative_sources.map((source, index) => (
            <li key={index} className="rounded border border-line bg-surface p-3 text-sm">
              <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="uppercase">{source.source_type}</span>
                {source.sentiment && (
                  <span className={`rounded-full px-2 py-0.5 ${SENTIMENT_STYLE[source.sentiment] ?? "bg-surface-muted text-ink-soft"}`}>
                    {source.sentiment}
                  </span>
                )}
                {source.created_at && <span>{formatAge(source.created_at)} · {formatUpdated(source.created_at)}</span>}
              </p>
              {source.summary && <p className="mt-1">{source.summary}</p>}
              {source.negative_keywords.length > 0 && (
                <p className="mt-1 text-xs text-warning-ink-soft">Flagged: {source.negative_keywords.join(", ")}</p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="rd-webcam" className="flex flex-col gap-2">
        <h3 id="rd-webcam" className="font-medium">
          Webcam history
        </h3>
        {detail.webcam_history.length === 0 && <p className="text-sm text-muted">No webcam captures yet.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          {detail.webcam_history.map((cam, index) => (
            <WebcamThumb key={index} webcam={cam} resortName={resort.name} />
          ))}
        </div>
      </section>
    </div>
  );
}

export function ResortDetailPage() {
  const { id } = useParams();
  const detail = useResortDetail(id);
  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col gap-4 p-4">
      <header>
        <Link to="/" className="text-sm text-link underline">
          ← Dashboard
        </Link>
      </header>
      <OfflineBanner />
      <ErrorBoundary label="the resort page">
        {detail.isPending && <div role="status" aria-label="Loading resort" className="h-48 animate-pulse rounded bg-surface-sunken" />}
        {detail.isError && (
          <p role="alert" className="rounded bg-danger-soft px-3 py-2 text-sm text-danger-ink">
            Could not load resort: {detail.error.message}
          </p>
        )}
        {detail.data && <Detail detail={detail.data} />}
      </ErrorBoundary>
    </div>
  );
}
