import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { usePrefs } from "../api/hooks";

/** Sends a first-time user to onboarding before anything else. */
export function RequireOnboarding({ children }: { children: ReactNode }) {
  const prefs = usePrefs();
  if (prefs.isPending) {
    return <div role="status" aria-label="Loading" className="m-4 h-24 animate-pulse rounded bg-surface-sunken" />;
  }
  // A failed preferences request must not trap the user in onboarding.
  if (prefs.data && !prefs.data.onboarded) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}
