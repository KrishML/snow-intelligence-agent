import type { SourceChip } from "../chat/reducer";
import { formatAge } from "../lib/format";

const LABELS: Record<SourceChip["source"], string> = {
  live: "Live",
  weekly_run: "Weekly run",
  webcam: "Webcam",
  unavailable: "Not available",
};

const TOOLS: Record<string, string> = {
  fetch_live_snow: "snow",
  search_flights_readonly: "flights",
  search_hotels_readonly: "hotels",
  filter_results: "rankings",
  get_historical_reliability: "history",
  fetch_webcam: "camera",
};

export function chipText(chip: SourceChip, now = Date.now()): string {
  const age = formatAge(chip.as_of, now);
  const subject = TOOLS[chip.name] ?? chip.name;
  return `${subject}: ${LABELS[chip.source]}${age ? ` · ${age}` : ""}`;
}

export function SourceChips({ sources }: { sources: SourceChip[] }) {
  // One chip per distinct fact source; repeated lookups of the same tool collapse.
  const unique = sources.filter(
    (chip, index) => sources.findIndex((c) => c.name === chip.name && c.source === chip.source && c.as_of === chip.as_of) === index,
  );
  return (
    <ul aria-label="Sources" className="mt-1 flex flex-wrap gap-1">
      {unique.map((chip, index) => (
        <li
          key={index}
          className={`rounded-full px-2 py-0.5 text-xs ${
            chip.source === "unavailable" ? "bg-warning-soft-strong text-warning-ink" : "bg-surface-sunken text-ink-soft"
          }`}
        >
          {chipText(chip)}
        </li>
      ))}
    </ul>
  );
}
