import { Link } from "react-router-dom";
import { usePrefs } from "../api/hooks";
import { ErrorBoundary } from "./ErrorBoundary";
import { OfflineBanner } from "./OfflineBanner";
import { PreferencesBar } from "./PreferencesBar";
import { EmailSetting, ExcludedAirlinesSetting, TelegramSetting } from "./SettingsSections";

export function SettingsPage() {
  const prefs = usePrefs();
  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Settings</h1>
        <Link to="/" className="text-sm text-link underline">
          ← Dashboard
        </Link>
      </header>
      <OfflineBanner />
      <ErrorBoundary label="settings">
        {prefs.isPending && <div role="status" aria-label="Loading settings" className="h-40 animate-pulse rounded bg-surface-sunken" />}
        {prefs.isError && (
          <p role="alert" className="rounded bg-danger-soft px-3 py-2 text-sm text-danger-ink">
            Could not load settings: {prefs.error.message}
          </p>
        )}
        {prefs.data && (
          <>
            <section aria-labelledby="set-trips" className="flex flex-col gap-3">
              <h2 id="set-trips" className="font-medium">
                Trips
              </h2>
              <PreferencesBar prefs={prefs.data} />
              <ExcludedAirlinesSetting prefs={prefs.data} />
            </section>
            <section aria-labelledby="set-notify" className="flex flex-col gap-3">
              <h2 id="set-notify" className="font-medium">
                Notifications
              </h2>
              <EmailSetting prefs={prefs.data} />
              <TelegramSetting prefs={prefs.data} />
            </section>
            <section aria-labelledby="set-later" className="text-sm text-muted">
              <h2 id="set-later" className="font-medium text-ink">
                Not available yet
              </h2>
              <p>Run schedule, notification preferences, payment methods, and data export or deletion are not part of this version.</p>
            </section>
          </>
        )}
      </ErrorBoundary>
    </div>
  );
}
