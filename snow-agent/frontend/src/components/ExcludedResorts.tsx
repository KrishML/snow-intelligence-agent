import type { ExcludedResort } from "../api/types";

export function ExcludedResorts({ excluded }: { excluded: ExcludedResort[] }) {
  if (excluded.length === 0) return null;
  return (
    <details className="rounded border border-line bg-surface p-3 text-sm">
      <summary className="cursor-pointer select-none font-medium">
        Why {excluded.length} other resort{excluded.length === 1 ? " was" : "s were"} excluded
      </summary>
      <ul className="mt-2 divide-y divide-surface-muted">
        {excluded.map((resort) => (
          <li key={resort.resort_id} className="flex justify-between gap-3 py-1.5">
            <span>
              {resort.name} <span className="text-xs text-muted">{resort.country}</span>
            </span>
            <span className="text-ink-soft">{resort.reason_label}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
