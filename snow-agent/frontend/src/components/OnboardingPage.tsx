import { useNavigate } from "react-router-dom";
import { usePatchPrefs, usePrefs } from "../api/hooks";
import { PreferencesBar } from "./PreferencesBar";
import { EmailSetting, TelegramSetting } from "./SettingsSections";

export function OnboardingPage() {
  const prefs = usePrefs();
  const patch = usePatchPrefs();
  const navigate = useNavigate();

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-4">
      <header>
        <h1 className="text-2xl font-semibold">Welcome to Snow Intelligence</h1>
        <p className="mt-1 text-sm text-muted">
          Tell us what you are looking for and where you travel from. You can change any of this later in settings.
        </p>
      </header>

      {prefs.isPending && <div role="status" aria-label="Loading preferences" className="h-32 animate-pulse rounded bg-surface-sunken" />}
      {prefs.isError && (
        <p role="alert" className="rounded bg-danger-soft px-3 py-2 text-sm text-danger-ink">
          Could not load preferences: {prefs.error.message}
        </p>
      )}
      {prefs.data && (
        <>
          <section aria-labelledby="onboard-trip" className="flex flex-col gap-3">
            <h2 id="onboard-trip" className="font-medium">
              1. Your trips
            </h2>
            <PreferencesBar prefs={prefs.data} />
          </section>
          <section aria-labelledby="onboard-contact" className="flex flex-col gap-3">
            <h2 id="onboard-contact" className="font-medium">
              2. Where to send plans (optional)
            </h2>
            <EmailSetting prefs={prefs.data} />
            <TelegramSetting prefs={prefs.data} />
          </section>
          <div className="flex items-center gap-3">
            <button
              onClick={() => patch.mutate({ onboarded: true }, { onSuccess: () => navigate("/", { replace: true }) })}
              disabled={patch.isPending}
              className="rounded bg-primary px-4 py-2 font-medium text-on-primary hover:bg-primary-hover disabled:opacity-50"
            >
              {patch.isPending ? "Saving…" : "Show me the snow"}
            </button>
            {patch.isError && (
              <p role="alert" className="text-sm text-danger">
                {patch.error.message}
              </p>
            )}
          </div>
        </>
      )}
    </main>
  );
}
