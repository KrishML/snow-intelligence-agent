import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Suspense, lazy, useEffect } from "react";
import { ApiError, ResponseShapeError, restoreSession } from "./api/client";
import { Dashboard } from "./components/Dashboard";
import { LoginGate } from "./components/LoginGate";
import { RequireOnboarding } from "./components/RequireOnboarding";
import { useUi } from "./store";

const PlansPage = lazy(() => import("./components/PlansPage").then((m) => ({ default: m.PlansPage })));
const PlanDetailPage = lazy(() => import("./components/PlansPage").then((m) => ({ default: m.PlanDetailPage })));

const OnboardingPage = lazy(() => import("./components/OnboardingPage").then((m) => ({ default: m.OnboardingPage })));
const SettingsPage = lazy(() => import("./components/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const ResortDetailPage = lazy(() =>
  import("./components/ResortDetailPage").then((m) => ({ default: m.ResortDetailPage })),
);
const CompareResortsPage = lazy(() =>
  import("./components/CompareResortsPage").then((m) => ({ default: m.CompareResortsPage })),
);
const ComparePlansPage = lazy(() =>
  import("./components/ComparePlansPage").then((m) => ({ default: m.ComparePlansPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Client errors and malformed responses will not improve on retry.
      retry: (count, error) =>
        !(error instanceof ResponseShapeError) &&
        !(error instanceof ApiError && error.status >= 400 && error.status < 500) &&
        count < 2,
    },
  },
});

export default function App() {
  const authStatus = useUi((s) => s.authStatus);
  useEffect(() => {
    void restoreSession();
  }, []);
  if (authStatus === "unknown") {
    return (
      <p role="status" className="p-6 text-sm text-muted">
        Loading…
      </p>
    );
  }
  return (
    <QueryClientProvider client={queryClient}>
      {authStatus === "signed_in" ? (
        <BrowserRouter>
          <Suspense fallback={<p role="status" className="p-6 text-sm text-muted">Loading…</p>}>
          <Routes>
            <Route path="/onboarding" element={<OnboardingPage />} />
            <Route path="/" element={<RequireOnboarding><Dashboard /></RequireOnboarding>} />
            <Route path="/settings" element={<RequireOnboarding><SettingsPage /></RequireOnboarding>} />
            <Route path="/resort/compare" element={<RequireOnboarding><CompareResortsPage /></RequireOnboarding>} />
            <Route path="/resort/:id" element={<RequireOnboarding><ResortDetailPage /></RequireOnboarding>} />
            <Route path="/plans" element={<RequireOnboarding><PlansPage /></RequireOnboarding>} />
            <Route path="/plans/compare" element={<RequireOnboarding><ComparePlansPage /></RequireOnboarding>} />
            <Route path="/plans/:id" element={<RequireOnboarding><PlanDetailPage /></RequireOnboarding>} />
            <Route path="*" element={<RequireOnboarding><Dashboard /></RequireOnboarding>} />
          </Routes>
          </Suspense>
        </BrowserRouter>
      ) : (
        <LoginGate />
      )}
    </QueryClientProvider>
  );
}
