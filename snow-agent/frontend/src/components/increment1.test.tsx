import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, ResponseShapeError, apiFetch, apiJson } from "../api/client";
import { runtimeConfigSchema } from "../api/schemas";
import { MemoryRouter } from "react-router-dom";
import { useUi } from "../store";
import { ErrorBoundary } from "./ErrorBoundary";
import { OfflineBanner } from "./OfflineBanner";
import { ResortCard, webcamState } from "./ResortCard";
import type { WeeklyResort } from "../api/types";

const webcam = (over: Partial<NonNullable<WeeklyResort["webcam"]>> = {}) => ({
  classification: "snow_good" as const,
  description: null,
  captured_at: "2026-12-01T08:00:00Z",
  image_url: "/api/dashboard/webcams/1",
  ...over,
});

describe("webcamState", () => {
  it("distinguishes the four placeholder states", () => {
    const none = { loaded: false, failed: false };
    expect(webcamState(webcam({ classification: "camera_offline" }), none)).toBe("offline");
    expect(webcamState(null, none)).toBe("not_captured");
    expect(webcamState(webcam({ image_url: null }), none)).toBe("not_captured");
    expect(webcamState(webcam(), { loaded: false, failed: true })).toBe("failed");
    expect(webcamState(webcam(), { loaded: true, failed: false })).toBe("image");
    expect(webcamState(webcam(), none)).toBe("loading");
  });
});

const resortFixture = {
  rank: 1, resort_id: "r", name: "Zermatt", country: "CH", region: null, altitude_base_m: 1600,
  nearest_airports: [], depth_cm: 120, temperature_c: -4, forecast_stable: false,
  historical_reliability_pct: 80, forecast_days: [],
  score: { total: 77, depth: 20, forecast: 10, historical: 20, qualitative: 10 },
  qualitative: null, webcam: null,
} satisfies WeeklyResort;

describe("ResortCard", () => {


  it("shows the compact summary with the breakdown collapsed", () => {
    const { container } = render(
      <MemoryRouter>
        <ResortCard resort={resortFixture} />
      </MemoryRouter>,
    );
    expect(screen.getByText("120 cm base")).toBeInTheDocument();
    expect(screen.getByText("Unsettled forecast")).toBeInTheDocument();
    expect(screen.getByText("Not captured this run")).toBeInTheDocument();
    expect(screen.queryByText(/^Captured /)).toBeNull();
    expect(container.querySelector("details")?.open).toBe(false);
  });
});

describe("ErrorBoundary", () => {
  it("shows a fallback and recovers on retry", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let shouldThrow = true;
    const Bomb = () => {
      if (shouldThrow) throw new Error("boom");
      return <p>fine</p>;
    };
    render(
      <ErrorBoundary label="the grid">
        <Bomb />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong in the grid");
    shouldThrow = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("fine")).toBeInTheDocument();
  });
});

describe("OfflineBanner", () => {
  it("appears when the browser goes offline", () => {
    render(<OfflineBanner />);
    expect(screen.queryByRole("alert")).toBeNull();
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    fireEvent(window, new Event("offline"));
    expect(screen.getByRole("alert")).toHaveTextContent("offline");
  });
});

describe("apiFetch errors", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reports 429 with Retry-After", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response("{}", { status: 429, headers: { "Retry-After": "30" } }),
    ));
    const error = await apiFetch("/x").catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(429);
    expect(error.retryAfterSeconds).toBe(30);
    expect(error.message).toContain("30 seconds");
  });

  it("maps network failures to status 0", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fail")));
    const error = await apiFetch("/x").catch((e) => e);
    expect(error.status).toBe(0);
  });
});

describe("session auth client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    useUi.getState().setSignedOut();
  });

  it("sends the CSRF token on writes only and never an Authorization header", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    useUi.getState().setSignedIn("csrf-abc");

    await apiFetch("/api/plans");
    await apiFetch("/api/plans/1", { method: "DELETE" });

    const [read, write] = fetchMock.mock.calls.map(([, init]) => init.headers);
    expect(read["X-CSRF-Token"]).toBeUndefined();
    expect(write["X-CSRF-Token"]).toBe("csrf-abc");
    expect(read.Authorization).toBeUndefined();
  });

  it("signs out on 401", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    useUi.getState().setSignedIn("csrf-abc");
    await apiFetch("/x").catch(() => undefined);
    expect(useUi.getState().authStatus).toBe("signed_out");
    expect(useUi.getState().csrfToken).toBeNull();
  });
});

describe("request IDs", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends a fresh ID on every call and quotes it on server errors", async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () => new Response("{}", { status: 500, statusText: "Boom", headers: { "X-Request-ID": "abcdef1234567890" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const first = await apiFetch("/a").catch((e) => e);
    await apiFetch("/b").catch(() => undefined);

    const ids = fetchMock.mock.calls.map(([, init]) => init.headers["X-Request-ID"]);
    expect(ids[0]).toMatch(/^[0-9a-f]{32}$/);
    expect(ids[0]).not.toBe(ids[1]);
    expect(first.requestId).toBe("abcdef1234567890");
    expect(first.message).toContain("(ref abcdef12)");
  });
});

describe("response validation", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("turns a malformed response into a typed error with the request ref", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ features: {} }), { status: 200, headers: { "X-Request-ID": "feedface12345678" } }),
      ),
    );
    const error = await apiJson("/api/config", runtimeConfigSchema).catch((e) => e);
    expect(error).toBeInstanceOf(ResponseShapeError);
    expect(error.message).toBe("The server sent an unexpected response (ref feedface).");
  });

  it("passes a valid response through unchanged", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ features: { booking_enabled: true }, telegram_bot_username: null }))),
    );
    expect(await apiJson("/api/config", runtimeConfigSchema)).toEqual({ features: { booking_enabled: true }, telegram_bot_username: null });
  });
});

describe("number formatting", () => {
  it("rounds to one decimal without trailing zeros", async () => {
    const { round1 } = await import("../lib/format");
    expect(round1(89.86175115207374)).toBe("89.9");
    expect(round1(86)).toBe("86");
    expect(round1(0.5)).toBe("0.5");
    expect(round1(null)).toBe("—");
    expect(round1(undefined)).toBe("—");
  });
});

describe("webcam captured label", () => {
  it("is not shown for an offline camera, where the time is just the attempt", () => {
    const offline = { classification: "camera_offline" as const, description: null, captured_at: "2026-12-02T14:26:00Z", image_url: null };
    render(
      <MemoryRouter>
        <ResortCard resort={{ ...resortFixture, webcam: offline }} />
      </MemoryRouter>,
    );
    expect(screen.getByText("Camera offline")).toBeInTheDocument();
    expect(screen.queryByText(/^Captured /)).toBeNull();
  });
});
