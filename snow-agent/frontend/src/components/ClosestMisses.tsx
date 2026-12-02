import type { ExcludedResort } from "../api/types";

const SHOWN = 3;

/** When nothing passes the gate, show the resorts that came closest and what stopped them. */
export function ClosestMisses({ excluded }: { excluded: ExcludedResort[] }) {
  const closest = [...excluded]
    .sort((a, b) => (b.depth_cm ?? -1) - (a.depth_cm ?? -1))
    .slice(0, SHOWN);
  if (closest.length === 0) return null;
  return (
    <section aria-label="Closest misses" className="rounded border border-line bg-surface p-3 text-sm">
      <h2 className="font-medium">Closest misses</h2>
      <ul className="mt-2 divide-y divide-surface-muted">
        {closest.map((resort) => (
          <li key={resort.resort_id} className="flex justify-between gap-3 py-1.5">
            <span>
              {resort.name} <span className="text-xs text-muted">{resort.country}</span>
              {resort.depth_cm !== null && <span className="ml-2 text-muted">{resort.depth_cm} cm</span>}
            </span>
            <span className="text-ink-soft">{resort.reason_label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
