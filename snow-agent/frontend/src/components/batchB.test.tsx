import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Plan, Weekly } from "../api/types";
import { ClosestMisses } from "./ClosestMisses";
import { ComparePlansPage } from "./ComparePlansPage";
import { PlansPage } from "./PlansPage";
import { StatusBanners } from "./StatusBanners";

const miss = (name: string, depth: number | null, label = "Rain forecast") => ({
  resort_id: name, name, country: "AT", reason: "rain_in_forecast", reason_label: label, depth_cm: depth, temperature_c: 1,
});

describe("ClosestMisses", () => {
  it("shows the three deepest excluded resorts with their reasons", () => {
    render(<ClosestMisses excluded={[miss("Shallow", 5), miss("Deep", 90), miss("Mid", 40), miss("Unknown", null), miss("Mid2", 30)]} />);
    const items = within(screen.getByLabelText("Closest misses")).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining("Deep"),
      expect.stringContaining("Mid"),
      expect.stringContaining("Mid2"),
    ]);
    expect(items[0]).toHaveTextContent("Rain forecast");
  });

  it("renders nothing without data", () => {
    const { container } = render(<ClosestMisses excluded={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("run progress bar", () => {
  const weekly = (resorts_checked: number | null): Weekly => ({
    mode: "sports", residence_city: "L", origin_airports: [], budget_total_gbp: null, run: null, last_updated: null,
    partial_failure: false, errors: {}, resorts: [], excluded: [],
    latest_attempt: { id: "r", status: "running", mode: "sports", run_date: "2026-12-02", started_at: null, completed_at: null, resorts_checked, resorts_passed: null, resorts_total: 40 },
  });

  it("is determinate when a count exists and indeterminate before it", () => {
    const { rerender } = render(<StatusBanners weekly={weekly(10)} />);
    const bar = screen.getByLabelText("Run progress") as HTMLProgressElement;
    expect(bar.max).toBe(40);
    expect(bar.value).toBe(10);
    rerender(<StatusBanners weekly={weekly(null)} />);
    expect(screen.getByLabelText("Run progress")).not.toHaveAttribute("value");
  });
});

const plan = (over: Partial<Plan>): Plan => ({
  id: "a", plan_number: 1, forked_from_id: null, session_id: "s", resort_id: "r", resort_name: "Zermatt",
  outbound_date: "2026-12-04", return_date: "2026-12-06", flight_option: null, hotel_option: null,
  flight_total_gbp: "100.00", hotel_total_gbp: "400.00", total_estimated_gbp: "500.00", session_notes: null,
  status: "draft", delivery_errors: null, created_at: new Date().toISOString(), updated_at: null, ...over,
});

function withProviders(ui: React.ReactNode, path: string, plans: Plan[], compare?: object) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      new Response(JSON.stringify(url.includes("/compare") ? compare : plans)),
    ),
  );
  const Location = () => <p data-testid="loc">{useLocation().pathname + useLocation().search}</p>;
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Location />
        <Routes>
          <Route path="/plans" element={ui} />
          <Route path="/plans/compare" element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("plan comparison", () => {
  it("selects two to three plans and navigates to the comparison", async () => {
    withProviders(<PlansPage />, "/plans", [plan({ id: "a" }), plan({ id: "b", resort_name: "Verbier" }), plan({ id: "c", resort_name: "Davos" }), plan({ id: "d", resort_name: "Zell" })]);
    const compare = await screen.findByRole("button", { name: /Compare selected/ });
    expect(compare).toBeDisabled();
    for (const name of [/Zermatt/, /Verbier/, /Davos/, /Zell/]) fireEvent.click(screen.getByRole("checkbox", { name }));
    // A fourth selection is ignored.
    expect(screen.getByRole("button", { name: "Compare selected (3)" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Compare selected (3)" }));
    expect(screen.getByTestId("loc")).toHaveTextContent("/plans/compare?ids=a&ids=b&ids=c");
  });

  it("highlights only the differing rows", async () => {
    withProviders(<ComparePlansPage />, "/plans/compare?ids=a&ids=b", [], {
      plans: [plan({ id: "a" }), plan({ id: "b", total_estimated_gbp: "650.00", status: "cancelled" })],
      differing_fields: ["total_estimated_gbp", "status"],
    });
    const total = (await screen.findByRole("rowheader", { name: /Estimated total/ })).closest("tr")!;
    expect(total).toHaveTextContent("(differs)");
    expect(total).toHaveTextContent("£500.00");
    expect(total).toHaveTextContent("£650.00");
    expect(screen.getByRole("rowheader", { name: /Resort/ }).closest("tr")).not.toHaveTextContent("(differs)");
  });

  it("asks for a valid selection when ids are missing", () => {
    withProviders(<ComparePlansPage />, "/plans/compare?ids=a", []);
    expect(screen.getByRole("alert")).toHaveTextContent("Choose two or three plans");
  });
});
