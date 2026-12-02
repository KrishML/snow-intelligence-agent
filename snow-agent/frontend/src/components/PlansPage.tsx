import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useCancelPlan, useForkPlan, usePlan, usePlans } from "../api/hooks";
import type { Plan } from "../api/types";
import { gbp, planIcs, planSummary, pricesStale } from "../lib/format";
import { ErrorBoundary } from "./ErrorBoundary";
import { OfflineBanner } from "./OfflineBanner";
import { PlanCard } from "./PlanCard";

type Filter = "all" | Plan["status"];
const FILTERS: Filter[] = ["all", "draft", "booked", "cancelled"];

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{title}</h1>
        <Link to="/" className="text-sm text-link underline">
          ← Dashboard
        </Link>
      </header>
      <OfflineBanner />
      <ErrorBoundary label={title.toLowerCase()}>{children}</ErrorBoundary>
    </div>
  );
}

function StaleNotice({ plan }: { plan: Plan }) {
  if (!plan.created_at || !pricesStale(plan.created_at)) return null;
  return (
    <p role="note" className="text-xs text-warning-ink-soft">
      Prices as of {new Date(plan.created_at).toLocaleDateString()}; they may have changed.
    </p>
  );
}

export function PlansPage() {
  const plans = usePlans();
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string[]>([]);
  const navigate = useNavigate();
  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : current.length < 3 ? [...current, id] : current,
    );
  const visible = (plans.data ?? []).filter((p) => filter === "all" || p.status === filter);

  return (
    <Shell title="My plans">
      <div role="group" aria-label="Filter by status" className="flex gap-2">
        {FILTERS.map((value) => (
          <button
            key={value}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className={`rounded-full border px-3 py-1 text-xs capitalize ${
              filter === value ? "border-primary bg-primary text-on-primary" : "border-line-strong bg-surface"
            }`}
          >
            {value}
          </button>
        ))}
      </div>
      {(plans.data?.length ?? 0) > 1 && (
        <div className="flex items-center gap-3 text-sm">
          <button
            disabled={selected.length < 2}
            onClick={() => navigate(`/plans/compare?${selected.map((id) => `ids=${id}`).join("&")}`)}
            className="rounded border border-line-strong bg-surface px-3 py-1.5 hover:bg-surface-muted disabled:opacity-50"
          >
            Compare selected ({selected.length})
          </button>
          <span className="text-muted">Select two or three plans.</span>
        </div>
      )}
      {plans.isPending && <div role="status" aria-label="Loading plans" className="h-24 animate-pulse rounded bg-surface-sunken" />}
      {plans.isError && (
        <p role="alert" className="rounded bg-danger-soft px-3 py-2 text-sm text-danger-ink">
          Could not load plans: {plans.error.message}
        </p>
      )}
      {plans.data && visible.length === 0 && (
        <p className="rounded border border-dashed border-line-strong p-6 text-center text-sm text-muted">
          {plans.data.length === 0
            ? "No plans yet. Ask the chat assistant to plan a trip."
            : `No ${filter} plans.`}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {visible.map((plan) => (
          <li key={plan.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              aria-label={`Select plan ${plan.plan_number ?? ""} ${plan.resort_name ?? ""} to compare`.replace(/\s+/g, " ")}
              checked={selected.includes(plan.id)}
              onChange={() => toggle(plan.id)}
              className="h-4 w-4"
            />
            <Link
              to={`/plans/${plan.id}`}
              className="flex flex-1 items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3 hover:bg-canvas"
            >
              <span>
                <span className="block font-medium">
                  {plan.plan_number !== null && (
                    <span className="mr-1 text-muted">#{plan.plan_number}</span>
                  )}
                  {plan.resort_name ?? "Selected resort"}
                </span>
                <span className="text-xs text-muted">
                  {plan.outbound_date} → {plan.return_date}
                </span>
              </span>
              <span className="text-right">
                <span className="block font-medium tabular-nums">{gbp(plan.total_estimated_gbp)}</span>
                <span className="text-xs uppercase text-muted">{plan.status}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Shell>
  );
}

export function PlanDetailPage() {
  const { id } = useParams();
  const plan = usePlan(id);
  const cancel = useCancelPlan();
  const fork = useForkPlan();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!plan.data) return;
    await navigator.clipboard.writeText(planSummary(plan.data));
    setCopied(true);
  };

  const downloadIcs = () => {
    if (!plan.data) return;
    const url = URL.createObjectURL(new Blob([planIcs(plan.data)], { type: "text/calendar" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `snow-trip-${plan.data.outbound_date}.ics`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Shell title="Plan">
      <Link to="/plans" className="text-sm text-link underline">
        All plans
      </Link>
      {plan.isPending && <div role="status" aria-label="Loading plan" className="h-40 animate-pulse rounded bg-surface-sunken" />}
      {plan.isError && (
        <p role="alert" className="rounded bg-danger-soft px-3 py-2 text-sm text-danger-ink">
          Could not load plan: {plan.error.message}
        </p>
      )}
      {plan.data && (
        <>
          <PlanCard
            plan={plan.data}
            onCancel={() => cancel.mutate(plan.data.id, { onSuccess: () => void plan.refetch() })}
          />
          <StaleNotice plan={plan.data} />
          {plan.data.forked_from_id && (
            <p className="text-xs text-muted">
              Copied from{" "}
              <Link className="underline" to={`/plans/${plan.data.forked_from_id}`}>
                an earlier plan
              </Link>
              . Prices were copied as stored and have not been re-checked.
            </p>
          )}
          {fork.isError && (
            <p role="alert" className="text-sm text-danger-ink">
              {fork.error.message}
            </p>
          )}
          {cancel.isError && (
            <p role="alert" className="text-sm text-danger-ink">
              {cancel.error.message}
            </p>
          )}
          <div className="flex gap-2">
            <button onClick={() => void copy()} className="rounded border border-line-strong bg-surface px-3 py-1.5 text-sm hover:bg-surface-muted">
              {copied ? "Copied" : "Copy summary"}
            </button>
            <button onClick={downloadIcs} className="rounded border border-line-strong bg-surface px-3 py-1.5 text-sm hover:bg-surface-muted">
              Add to calendar (.ics)
            </button>
            <button
              onClick={() => fork.mutate(plan.data.id, { onSuccess: (copy) => navigate(`/plans/${copy.id}`) })}
              disabled={fork.isPending}
              className="rounded border border-line-strong bg-surface px-3 py-1.5 text-sm hover:bg-surface-muted disabled:opacity-50"
            >
              Copy as new draft
            </button>
          </div>
        </>
      )}
    </Shell>
  );
}
