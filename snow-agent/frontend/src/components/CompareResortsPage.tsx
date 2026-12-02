import { Link, useSearchParams } from "react-router-dom";
import { useWeekly } from "../api/hooks";
import type { WeeklyResort } from "../api/types";
import { ErrorBoundary } from "./ErrorBoundary";
import { OfflineBanner } from "./OfflineBanner";

type Row = {
  label: string;
  value: (r: WeeklyResort) => number | string | null;
  // Higher wins for numeric rows that carry a "best" marker.
  best?: boolean;
  unit?: string;
};

const ROWS: Row[] = [
  { label: "Rank", value: (r) => r.rank },
  { label: "Score", value: (r) => r.score.total, best: true, unit: " / 100" },
  { label: "Base depth", value: (r) => r.depth_cm, best: true, unit: " cm" },
  { label: "Temperature", value: (r) => (r.temperature_c === null ? null : Math.round(r.temperature_c * 10) / 10), unit: "°C" },
  { label: "Forecast", value: (r) => (r.forecast_stable === null ? null : r.forecast_stable ? "Stable" : "Unsettled") },
  { label: "Reliability", value: (r) => (r.historical_reliability_pct === null ? null : Math.round(r.historical_reliability_pct * 10) / 10), best: true, unit: "%" },
  { label: "Depth score", value: (r) => r.score.depth, best: true, unit: " / 30" },
  { label: "Forecast score", value: (r) => r.score.forecast, best: true, unit: " / 30" },
  { label: "History score", value: (r) => r.score.historical, best: true, unit: " / 25" },
  { label: "Reports score", value: (r) => r.score.qualitative, best: true, unit: " / 20" },
  { label: "Base altitude", value: (r) => r.altitude_base_m, unit: " m" },
  { label: "Nearest airports", value: (r) => r.nearest_airports.join(", ") },
];

/** Side-by-side view of the resorts already on the dashboard; no extra data is fetched. */
export function CompareResortsPage() {
  const [params] = useSearchParams();
  const ids = params.getAll("ids");
  const weekly = useWeekly();
  const resorts = ids
    .map((id) => weekly.data?.resorts.find((r) => r.resort_id === id))
    .filter((r): r is WeeklyResort => r !== undefined);

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Compare resorts</h1>
        <Link to="/" className="text-sm text-link underline">
          ← Dashboard
        </Link>
      </header>
      <OfflineBanner />
      <ErrorBoundary label="the comparison">
        {weekly.isPending && <div role="status" aria-label="Loading comparison" className="h-40 animate-pulse rounded bg-surface-sunken" />}
        {weekly.isError && (
          <p role="alert" className="rounded bg-danger-soft px-3 py-2 text-sm text-danger-ink">
            Could not load results: {weekly.error.message}
          </p>
        )}
        {weekly.data && (ids.length < 2 || ids.length > 3) && (
          <p role="alert" className="rounded bg-danger-soft px-3 py-2 text-sm text-danger-ink">
            Choose two or three resorts to compare.
          </p>
        )}
        {weekly.data && ids.length >= 2 && ids.length <= 3 && resorts.length < ids.length && (
          <p role="alert" className="rounded bg-warning-soft px-3 py-2 text-sm text-warning-ink">
            Some of those resorts are not in the latest results, so they cannot be compared.
          </p>
        )}
        {resorts.length >= 2 && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Resort comparison; the best value in each scored row is marked</caption>
              <thead>
                <tr>
                  <th scope="col" className="p-2 text-left font-medium text-muted">Measure</th>
                  {resorts.map((r) => (
                    <th key={r.resort_id} scope="col" className="p-2 text-left font-medium">
                      <Link to={`/resort/${r.resort_id}`} className="text-link underline">
                        {r.name}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => {
                  const values = resorts.map(row.value);
                  const numbers = values.filter((v): v is number => typeof v === "number");
                  const top = row.best && numbers.length > 1 ? Math.max(...numbers) : null;
                  const unique = new Set(numbers).size > 1;
                  return (
                    <tr key={row.label} className="border-t border-line">
                      <th scope="row" className="p-2 text-left font-medium text-muted">{row.label}</th>
                      {values.map((value, index) => {
                        const isBest = top !== null && unique && value === top;
                        return (
                          <td key={resorts[index].resort_id} className={`p-2 tabular-nums ${isBest ? "bg-success-soft font-medium text-success-ink" : ""}`}>
                            {value === null ? "—" : `${value}${row.unit ?? ""}`}
                            {isBest && <span className="ml-1 text-xs">(best)</span>}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </ErrorBoundary>
    </div>
  );
}
