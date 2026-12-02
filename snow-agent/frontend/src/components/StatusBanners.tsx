import { ageHours, formatUpdated } from "../lib/format";
import type { Weekly } from "../api/types";

const STALE_AFTER_HOURS = 24 * 8;

export function StatusBanners({ weekly }: { weekly: Weekly }) {
  const age = ageHours(weekly.last_updated);
  const attempt = weekly.latest_attempt;
  const errorCount = Object.keys(weekly.errors).length;

  return (
    <div className="flex flex-col gap-2">
      {attempt?.status === "failed" && (
        <p role="alert" className="rounded border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger-ink-strong">
          The latest weekly run failed ({formatUpdated(attempt.started_at)}). Showing the previous
          completed run.
        </p>
      )}
      {attempt?.status === "running" && (
        <div role="status" className="rounded border border-info-line bg-info-soft px-3 py-2 text-sm text-info-ink">
          <p>
            A weekly run is in progress
            {attempt.resorts_checked !== null && attempt.resorts_total
              ? ` (${attempt.resorts_checked} of ${attempt.resorts_total} resorts checked)`
              : attempt.resorts_total
                ? ` (${attempt.resorts_total} resorts)`
                : ""}
            . Results below are from the last completed run.
          </p>
          {attempt.resorts_total ? (
            <progress
              aria-label="Run progress"
              className="mt-2 h-2 w-full"
              max={attempt.resorts_total}
              // Without a count the bar stays indeterminate rather than showing a false 0%.
              {...(attempt.resorts_checked !== null ? { value: attempt.resorts_checked } : {})}
            />
          ) : null}
        </div>
      )}
      {weekly.partial_failure && (
        <p role="alert" className="rounded border border-warning-line bg-warning-soft px-3 py-2 text-sm text-warning-ink">
          This run completed with {errorCount} data-source problem{errorCount === 1 ? "" : "s"}; some
          scores may use neutral defaults.
        </p>
      )}
      {age !== null && age > STALE_AFTER_HOURS && (
        <p role="alert" className="rounded border border-warning-line bg-warning-soft px-3 py-2 text-sm text-warning-ink">
          These results are more than a week old.
        </p>
      )}
    </div>
  );
}

export function UpdatedBadge({ weekly }: { weekly: Weekly }) {
  return (
    <span className="rounded-full bg-surface-sunken px-3 py-1 text-xs font-medium text-ink-soft">
      Updated {formatUpdated(weekly.last_updated)}
    </span>
  );
}
