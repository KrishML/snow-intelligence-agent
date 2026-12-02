import { Link, useSearchParams } from "react-router-dom";
import { usePlanComparison } from "../api/hooks";
import type { Plan } from "../api/types";
import { gbp } from "../lib/format";
import { ErrorBoundary } from "./ErrorBoundary";
import { OfflineBanner } from "./OfflineBanner";

type Row = { field: string; label: string; show: (plan: Plan) => string };

const ROWS: Row[] = [
  { field: "plan_number", label: "Plan", show: (p) => (p.plan_number !== null ? `#${p.plan_number}` : "—") },
  { field: "resort_name", label: "Resort", show: (p) => p.resort_name ?? "—" },
  { field: "outbound_date", label: "Outbound", show: (p) => p.outbound_date },
  { field: "return_date", label: "Return", show: (p) => p.return_date },
  { field: "flight_total_gbp", label: "Flight", show: (p) => gbp(p.flight_total_gbp) },
  { field: "hotel_total_gbp", label: "Accommodation", show: (p) => gbp(p.hotel_total_gbp) },
  { field: "total_estimated_gbp", label: "Estimated total", show: (p) => gbp(p.total_estimated_gbp) },
  { field: "status", label: "Status", show: (p) => p.status },
];

export function ComparePlansPage() {
  const [params] = useSearchParams();
  const ids = params.getAll("ids");
  const comparison = usePlanComparison(ids);

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Compare plans</h1>
        <Link to="/plans" className="text-sm text-link underline">
          ← My plans
        </Link>
      </header>
      <OfflineBanner />
      <ErrorBoundary label="the comparison">
        {(ids.length < 2 || ids.length > 3) && (
          <p role="alert" className="rounded bg-danger-soft px-3 py-2 text-sm text-danger-ink">
            Choose two or three plans to compare.
          </p>
        )}
        {comparison.isPending && ids.length >= 2 && (
          <div role="status" aria-label="Loading comparison" className="h-40 animate-pulse rounded bg-surface-sunken" />
        )}
        {comparison.isError && (
          <p role="alert" className="rounded bg-danger-soft px-3 py-2 text-sm text-danger-ink">
            Could not compare plans: {comparison.error.message}
          </p>
        )}
        {comparison.data && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Plan comparison; differing values are marked</caption>
              <thead>
                <tr>
                  <th scope="col" className="p-2 text-left font-medium text-muted">
                    Detail
                  </th>
                  {comparison.data.plans.map((plan) => (
                    <th key={plan.id} scope="col" className="p-2 text-left font-medium">
                      <Link to={`/plans/${plan.id}`} className="text-link underline">
                        {plan.resort_name ?? "Plan"} {plan.plan_number !== null ? `#${plan.plan_number}` : ""}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.filter((row) => row.field !== "plan_number").map((row) => {
                  const differs = comparison.data.differing_fields.includes(row.field);
                  return (
                    <tr key={row.field} className={`border-t border-line ${differs ? "bg-warning-soft" : ""}`}>
                      <th scope="row" className="p-2 text-left font-medium text-muted">
                        {row.label}
                        {differs && <span className="ml-1 text-xs text-warning-ink">(differs)</span>}
                      </th>
                      {comparison.data.plans.map((plan) => (
                        <td key={plan.id} className="p-2 tabular-nums">
                          {row.show(plan)}
                        </td>
                      ))}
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
