import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Plan } from "../api/types";
import { planIcs, planSummary, pricesStale } from "../lib/format";
import { PlanDetailPage, PlansPage } from "./PlansPage";

const plan = (over: Partial<Plan>): Plan => ({
  id: "p1",
  plan_number: 1,
  forked_from_id: null,
  session_id: "s",
  resort_id: "r",
  resort_name: "Zermatt",
  outbound_date: "2026-12-04",
  return_date: "2026-12-06",
  flight_option: null,
  hotel_option: null,
  flight_total_gbp: null,
  hotel_total_gbp: null,
  delivery_errors: null,
  updated_at: null,
  total_estimated_gbp: "500",
  session_notes: null,
  status: "draft",
  created_at: new Date().toISOString(),
  ...over,
});

function renderAt(path: string, plans: Plan[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      new Response(JSON.stringify(url.endsWith("/api/plans") ? plans : plans[0]), { status: 200 }),
    ),
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/plans" element={<PlansPage />} />
          <Route path="/plans/:id" element={<PlanDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("PlansPage", () => {
  it("lists plans and filters by status", async () => {
    renderAt("/plans", [plan({}), plan({ id: "p2", resort_name: "Verbier", status: "cancelled" })]);
    expect(await screen.findByText("Zermatt")).toBeInTheDocument();
    expect(screen.getByText("Verbier")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "cancelled" }));
    expect(screen.queryByText("Zermatt")).toBeNull();
    expect(screen.getByText("Verbier")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    renderAt("/plans", []);
    expect(await screen.findByText(/No plans yet/)).toBeInTheDocument();
  });
});

describe("PlanDetailPage", () => {
  it("flags old prices and omits the draft notice for booked plans", async () => {
    const old = new Date(Date.now() - 10 * 86_400_000).toISOString();
    renderAt("/plans/p1", [plan({ status: "booked", created_at: old })]);
    expect(await screen.findByText(/they may have changed/)).toBeInTheDocument();
    expect(screen.queryByText(/No booking or payment has been made/)).toBeNull();
  });
});

describe("plan fork", () => {
  it("shows the plan number and a note on copied prices", async () => {
    renderAt("/plans/p1", [plan({ forked_from_id: "p0" })]);
    expect(await screen.findByText(/have not been re-checked/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy as new draft" })).toBeInTheDocument();
  });

  it("numbers plans in the list", async () => {
    renderAt("/plans", [plan({ plan_number: 4 })]);
    expect(await screen.findByText("#4")).toBeInTheDocument();
  });
});

describe("plan helpers", () => {
  it("detects stale prices", () => {
    expect(pricesStale("2026-01-01T00:00:00Z", Date.parse("2026-01-10T00:00:00Z"))).toBe(true);
    expect(pricesStale("2026-01-01T00:00:00Z", Date.parse("2026-01-02T00:00:00Z"))).toBe(false);
  });

  it("builds an inclusive all-day ics event", () => {
    const ics = planIcs(plan({ resort_name: "Zer,matt" }));
    expect(ics).toContain("DTSTART;VALUE=DATE:20261204");
    expect(ics).toContain("DTEND;VALUE=DATE:20261207");
    expect(ics).toContain("SUMMARY:Snow trip: Zer matt");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  });

  it("summarises a plan", () => {
    expect(planSummary(plan({}))).toContain("Estimated total: £500.00");
  });
});
