import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Weekly } from "../api/types";
import { ExcludedResorts } from "./ExcludedResorts";
import { ForecastSparkline } from "./Sparkline";
import { StatusBanners } from "./StatusBanners";

describe("ExcludedResorts", () => {
  it("renders nothing when no resort was excluded", () => {
    const { container } = render(<ExcludedResorts excluded={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("lists each resort with its plain-language reason", () => {
    render(
      <ExcludedResorts
        excluded={[
          { resort_id: "1", name: "Rainy", country: "AT", reason: "rain_in_forecast", reason_label: "Rain forecast", depth_cm: 50, temperature_c: 1 },
          { resort_id: "2", name: "Bare", country: "CH", reason: "depth_below_threshold", reason_label: "Not enough snow depth", depth_cm: 5, temperature_c: -1 },
        ]}
      />,
    );
    expect(screen.getByText("Why 2 other resorts were excluded")).toBeInTheDocument();
    expect(screen.getByText("Rain forecast")).toBeInTheDocument();
    expect(screen.getByText("Not enough snow depth")).toBeInTheDocument();
  });
});

describe("ForecastSparkline", () => {
  it("draws one bar per day with an accessible text summary", () => {
    render(
      <ForecastSparkline
        days={[
          { date: "2026-12-05", temp_max_c: -3, rain_sum_mm: 0, snowfall_sum_cm: 10 },
          { date: "2026-12-06", temp_max_c: null, rain_sum_mm: 0, snowfall_sum_cm: null },
        ]}
      />,
    );
    expect(screen.getAllByTestId("snow-bar")).toHaveLength(2);
    expect(screen.getByRole("img")).toHaveAttribute("aria-label", expect.stringContaining("2026-12-05: -3°C, 10 cm snow"));
  });

  it("shows a message instead of an empty chart", () => {
    render(<ForecastSparkline days={[]} />);
    expect(screen.getByText("No forecast data.")).toBeInTheDocument();
  });
});

describe("run progress banner", () => {
  const weekly = (resorts_checked: number | null): Weekly => ({
    mode: "sports", residence_city: "London", origin_airports: [], budget_total_gbp: null, run: null,
    last_updated: null, partial_failure: false, errors: {}, resorts: [], excluded: [],
    latest_attempt: {
      id: "r", status: "running", mode: "sports", run_date: "2026-12-02", started_at: null,
      completed_at: null, resorts_checked, resorts_passed: null, resorts_total: 40,
    },
  });

  it("shows checked of total when the API reports progress, else just the total", () => {
    const { rerender } = render(<StatusBanners weekly={weekly(12)} />);
    expect(screen.getByRole("status")).toHaveTextContent("12 of 40 resorts checked");
    rerender(<StatusBanners weekly={weekly(null)} />);
    expect(screen.getByRole("status")).toHaveTextContent("(40 resorts)");
  });
});
