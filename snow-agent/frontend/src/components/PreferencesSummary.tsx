import { Link } from "react-router-dom";
import type { Prefs } from "../api/types";
import { gbp } from "../lib/format";

/** Compact stand-in for the preferences bar on narrow screens; edits happen in settings. */
export function PreferencesSummary({ prefs }: { prefs: Prefs }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded border border-line bg-surface px-3 py-2 text-sm">
      <p>
        {prefs.residence_city} · {prefs.mode === "sports" ? "Winter sports" : "Snow tourism"} ·{" "}
        {prefs.budget_total_gbp ? gbp(prefs.budget_total_gbp) : "no budget"}
      </p>
      <Link to="/settings" className="shrink-0 text-link underline">
        Change
      </Link>
    </div>
  );
}
