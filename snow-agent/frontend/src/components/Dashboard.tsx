import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useCancelPlan, usePlans, usePrefs, useRefresh, useWeekly } from "../api/hooks";
import { logout } from "../api/client";
import { useChat } from "../chat/useChat";
import { useUi } from "../store";
import { ChatSheet } from "./ChatSheet";
import { ExcludedResorts } from "./ExcludedResorts";
import { ClosestMisses } from "./ClosestMisses";
import { ErrorBoundary } from "./ErrorBoundary";
import { OfflineBanner } from "./OfflineBanner";
import { ResortGridSkeleton } from "./Skeletons";
import { PlanCard } from "./PlanCard";
import { PreferencesBar } from "./PreferencesBar";
import { PreferencesSummary } from "./PreferencesSummary";
import { ResortCard } from "./ResortCard";
import { StatusBanners, UpdatedBadge } from "./StatusBanners";

// Chat pulls in the markdown renderer, so load it only when the panel is shown.
const ChatPanel = lazy(() => import("./ChatPanel").then((m) => ({ default: m.ChatPanel })));

const DESKTOP = "(min-width: 1024px)";

function useIsDesktop(): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia?.(DESKTOP).matches ?? true);
  useEffect(() => {
    const query = window.matchMedia?.(DESKTOP);
    if (!query) return;
    const onChange = () => setMatches(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return matches;
}

export function Dashboard() {
  const isDesktop = useIsDesktop();
  const prefs = usePrefs();
  const weekly = useWeekly();
  const plans = usePlans();
  const refresh = useRefresh();
  const cancelPlan = useCancelPlan();
  const isAdmin = useUi((s) => s.isAdmin);
  const [searchParams] = useSearchParams();
  const ask = searchParams.get("ask") ?? "";
  const navigate = useNavigate();
  // A deep link such as /?ask=Plan a trip to X opens chat with that text ready to send.
  const [chatOpen, setChatOpen] = useState(ask !== "");
  const chatButton = useRef<HTMLButtonElement>(null);
  const chat = useChat();
  // One conversation for the whole visit: it starts when chat is first shown (the desktop panel
  // or the mobile sheet) and ends when the dashboard goes away, not when the sheet closes.
  const chatStarted = useRef(false);
  useEffect(() => {
    if ((isDesktop || chatOpen) && !chatStarted.current) {
      chatStarted.current = true;
      void chat.connect();
    }
  }, [isDesktop, chatOpen, chat]);
  useEffect(
    () => () => {
      void chat.end();
    },
    [],
  );
  const [compare, setCompare] = useState<string[]>([]);
  const toggleCompare = (id: string) =>
    setCompare((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : current.length < 3 ? [...current, id] : current,
    );
  const latestPlan = plans.data?.find((plan) => plan.status === "draft");

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Snow Intelligence</h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {weekly.data && <UpdatedBadge weekly={weekly.data} />}
          {isAdmin && (
            <button
              onClick={() => refresh.mutate()}
              disabled={refresh.isPending || weekly.data?.latest_attempt?.status === "running"}
              className="rounded border border-line-strong bg-surface px-3 py-1.5 text-sm hover:bg-surface-muted disabled:opacity-50"
            >
              {refresh.isPending ? "Starting…" : "Refresh data"}
            </button>
          )}
          <button
            ref={chatButton}
            onClick={() => setChatOpen((open) => !open)}
            aria-haspopup="dialog"
            aria-expanded={chatOpen}
            className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-on-primary lg:hidden"
          >
            Chat
          </button>
          <Link to="/plans" className="text-sm text-link underline">
            My plans
          </Link>
          <Link to="/settings" className="text-sm text-link underline">
            Settings
          </Link>
          <button onClick={() => void logout()} className="text-sm text-muted underline">
            Sign out
          </button>
        </div>
      </header>

      <OfflineBanner />
      {prefs.isError && (
        <p role="alert" className="rounded bg-danger-soft px-3 py-2 text-sm text-danger-ink">
          Could not load preferences: {prefs.error.message}
        </p>
      )}
      {prefs.isPending && <div className="h-16 animate-pulse rounded bg-surface-sunken" aria-hidden />}
      {prefs.data && (
        <>
          <div className="hidden sm:block">
            <PreferencesBar prefs={prefs.data} />
          </div>
          <div className="sm:hidden">
            <PreferencesSummary prefs={prefs.data} />
          </div>
        </>
      )}
      {refresh.isError && (
        <p role="alert" className="rounded bg-danger-soft px-3 py-2 text-sm text-danger-ink">
          {refresh.error.message}
        </p>
      )}
      {refresh.isSuccess && (
        <p role="status" className="rounded bg-info-soft px-3 py-2 text-sm text-info-ink">
          Refresh started. Results will update when the run completes.
        </p>
      )}

      <div className="grid flex-1 gap-4 lg:grid-cols-[1fr_24rem]">
        <main className="flex flex-col gap-4">
          {weekly.isPending && <ResortGridSkeleton />}
          {weekly.isError && (
            <p role="alert" className="rounded bg-danger-soft px-3 py-2 text-sm text-danger-ink">
              Could not load results: {weekly.error.message}
            </p>
          )}
          {weekly.data && (
            <>
              <StatusBanners weekly={weekly.data} />
              {weekly.data.run === null ? (
                <p className="rounded border border-dashed border-line-strong p-6 text-center text-sm text-muted">
                  No completed {weekly.data.mode === "sports" ? "winter sports" : "snow tourism"} run
                  yet. Use “Refresh data” to start one.
                </p>
              ) : weekly.data.resorts.length === 0 ? (
                <>
                  <p className="rounded border border-dashed border-line-strong p-6 text-center text-sm text-muted">
                    No resorts passed the snow gate in the latest run.
                  </p>
                  <ClosestMisses excluded={weekly.data.excluded} />
                </>
              ) : (
                <ErrorBoundary label="the resort list">
                  {weekly.data.resorts.length > 1 && (
                    <div className="flex items-center gap-3 text-sm">
                      <button
                        disabled={compare.length < 2}
                        onClick={() => navigate(`/resort/compare?${compare.map((id) => `ids=${id}`).join("&")}`)}
                        className="rounded border border-line-strong bg-surface px-3 py-1.5 hover:bg-surface-muted disabled:opacity-50"
                      >
                        Compare resorts ({compare.length})
                      </button>
                      <span className="text-muted">Tick two or three cards.</span>
                    </div>
                  )}
                  <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {weekly.data.resorts.map((resort) => (
                      <ResortCard
                        key={resort.resort_id}
                        resort={resort}
                        selected={compare.includes(resort.resort_id)}
                        onToggleCompare={() => toggleCompare(resort.resort_id)}
                      />
                    ))}
                  </div>
                </ErrorBoundary>
              )}
              <ExcludedResorts excluded={weekly.data.excluded ?? []} />
            </>
          )}
          {latestPlan && (
            <section aria-label="Latest plan" className="max-w-md">
              <h2 className="mb-2 text-sm font-semibold text-ink-soft">Latest plan</h2>
              <PlanCard plan={latestPlan} onCancel={() => cancelPlan.mutate(latestPlan.id)} />
              {cancelPlan.isError && (
                <p role="alert" className="mt-2 text-sm text-danger-ink">
                  {cancelPlan.error.message}
                </p>
              )}
            </section>
          )}
        </main>

        {isDesktop && (
          <aside>
            <ErrorBoundary label="chat">
              <Suspense fallback={<div role="status" aria-label="Loading chat" className="h-48 animate-pulse rounded bg-surface-sunken" />}>
                <ChatPanel chat={chat} initialDraft={ask} />
              </Suspense>
            </ErrorBoundary>
          </aside>
        )}
      </div>
      {!isDesktop && (
        <ChatSheet chat={chat} open={chatOpen} onOpenChange={setChatOpen} returnFocusTo={chatButton} initialDraft={ask} />
      )}
    </div>
  );
}
