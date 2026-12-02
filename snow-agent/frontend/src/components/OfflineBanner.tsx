import { useSyncExternalStore } from "react";

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}

export function OfflineBanner() {
  if (useOnline()) return null;
  return (
    <p role="alert" className="rounded border border-warning-line bg-warning-soft px-3 py-2 text-sm text-warning-ink">
      You are offline. Showing the last loaded data; it will refresh when you reconnect.
    </p>
  );
}
