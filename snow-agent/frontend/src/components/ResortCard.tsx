import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { WeeklyResort } from "../api/types";
import { formatUpdated, round1 } from "../lib/format";
import { ForecastSparkline } from "./Sparkline";

const LABELS = {
  snow_good: "Good snow",
  snow_poor: "Poor snow",
  no_snow: "No snow",
  camera_offline: "Camera offline",
} as const;

type Webcam = NonNullable<WeeklyResort["webcam"]>;

export type WebcamState = "image" | "offline" | "not_captured" | "failed" | "loading";

export function webcamState(
  webcam: Webcam | null,
  image: { loaded: boolean; failed: boolean },
): WebcamState {
  if (webcam?.classification === "camera_offline") return "offline";
  if (!webcam || !webcam.image_url) return "not_captured";
  if (image.failed) return "failed";
  return image.loaded ? "image" : "loading";
}

const PLACEHOLDER_TEXT: Record<Exclude<WebcamState, "image">, string> = {
  offline: "Camera offline",
  not_captured: "Not captured this run",
  failed: "Image failed to load",
  loading: "Loading image…",
};

export function WebcamThumb({ webcam, resortName }: { webcam: Webcam | null; resortName: string }) {
  const url = webcam?.image_url ?? null;
  const [image, setImage] = useState({ loaded: false, failed: false });
  useEffect(() => setImage({ loaded: false, failed: false }), [url]);
  const state = webcamState(webcam, image);

  return (
    // Without an image the placeholder is kept short so the numbers stay above the fold on phones.
    <div
      className={`relative w-full overflow-hidden rounded bg-surface-sunken ${
        state === "offline" || state === "not_captured" ? "aspect-[16/5]" : "aspect-video"
      }`}
    >
      {/* The session cookie authenticates this same-origin request. */}
      {url && state !== "offline" && !image.failed && (
        <img
          src={url}
          alt={`Webcam view of ${resortName}`}
          loading="lazy"
          onLoad={() => setImage({ loaded: true, failed: false })}
          onError={() => setImage({ loaded: false, failed: true })}
          className={`h-full w-full object-cover ${image.loaded ? "" : "invisible absolute"}`}
        />
      )}
      {state !== "image" && (
        <div
          data-webcam-state={state}
          className={`flex h-full items-center justify-center text-xs text-muted ${
            state === "loading" ? "animate-pulse" : ""
          }`}
        >
          {PLACEHOLDER_TEXT[state]}
        </div>
      )}
      {webcam && state !== "offline" && state !== "not_captured" && (
        <span className="absolute left-2 top-2 rounded bg-overlay/60 px-1.5 py-0.5 text-xs text-on-primary">
          {LABELS[webcam.classification]}
        </span>
      )}
      {webcam?.captured_at && (state === "image" || state === "loading" || state === "failed") && (
        <span className="absolute bottom-2 right-2 rounded bg-overlay/60 px-1.5 py-0.5 text-xs text-on-primary">
          Captured {formatUpdated(webcam.captured_at)}
        </span>
      )}
    </div>
  );
}

function ScorePart({ label, value, max }: { label: string; value: number | null; max: number }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-20 text-muted">{label}</span>
      <div className="h-1.5 flex-1 rounded bg-surface-sunken">
        <div className="h-1.5 rounded bg-accent" style={{ width: `${((value ?? 0) / max) * 100}%` }} />
      </div>
      <span className="w-10 text-right tabular-nums">
        {value ?? "—"}/{max}
      </span>
    </div>
  );
}

function ForecastBadge({ stable }: { stable: boolean | null }) {
  if (stable === null) return <span className="rounded bg-surface-muted px-2 py-0.5 text-muted">Forecast n/a</span>;
  return stable ? (
    <span className="rounded bg-success-soft px-2 py-0.5 text-success-ink">Stable forecast</span>
  ) : (
    <span className="rounded bg-warning-soft-strong px-2 py-0.5 text-warning-ink">Unsettled forecast</span>
  );
}

export function ResortCard({
  resort,
  selected = false,
  onToggleCompare,
}: {
  resort: WeeklyResort;
  selected?: boolean;
  onToggleCompare?: () => void;
}) {
  const { score } = resort;
  return (
    <article
      aria-label={`${resort.name} rank ${resort.rank}`}
      className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 shadow-sm"
    >
      <WebcamThumb webcam={resort.webcam} resortName={resort.name} />
      <header className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">
            <span className="mr-1 text-muted">#{resort.rank}</span>
            <Link to={`/resort/${resort.resort_id}`} className="hover:underline">
              {resort.name}
            </Link>
          </h3>
          <p className="text-xs text-muted">
            {resort.country}
            {resort.region ? ` · ${resort.region}` : ""} · base {resort.altitude_base_m} m
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-semibold tabular-nums">{score.total ?? "—"}</p>
          <p className="text-xs text-muted">/ 100</p>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded bg-surface-muted px-2 py-0.5 font-medium">
          {resort.depth_cm ?? "—"} cm base
        </span>
        <ForecastBadge stable={resort.forecast_stable} />
      </div>

      {onToggleCompare && (
        <label className="flex w-fit items-center gap-2 text-xs text-muted">
          <input type="checkbox" checked={selected} onChange={onToggleCompare} className="h-4 w-4" />
          Compare {resort.name}
        </label>
      )}

      <details className="group text-sm">
        <summary className="cursor-pointer select-none text-link hover:underline">
          Score breakdown
        </summary>
        <div className="mt-2 flex flex-col gap-3">
          <dl className="grid grid-cols-2 gap-2 text-center text-xs">
            <div>
              <dt className="text-muted">Temp</dt>
              <dd className="font-medium">{round1(resort.temperature_c)}°C</dd>
            </div>
            <div>
              <dt className="text-muted">Reliability</dt>
              <dd className="font-medium">{round1(resort.historical_reliability_pct)}%</dd>
            </div>
          </dl>
          <ForecastSparkline days={resort.forecast_days ?? []} />
          <div className="flex flex-col gap-1">
            <ScorePart label="Depth" value={score.depth} max={30} />
            <ScorePart label="Forecast" value={score.forecast} max={30} />
            <ScorePart label="History" value={score.historical} max={25} />
            <ScorePart label="Reports" value={score.qualitative} max={20} />
          </div>
          {resort.qualitative?.summary && (
            <p className="text-ink-soft">{resort.qualitative.summary}</p>
          )}
          {resort.qualitative && resort.qualitative.negative_keywords.length > 0 && (
            <p className="text-xs text-warning-ink-soft">
              Flagged: {resort.qualitative.negative_keywords.join(", ")}
            </p>
          )}
        </div>
      </details>
    </article>
  );
}
