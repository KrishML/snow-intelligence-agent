import type { Page } from "@playwright/test";

export const CITIES = [
  { city: "London", country: "United Kingdom", airports: ["LHR", "LGW", "STN", "LTN", "LCY"] },
  { city: "Manchester", country: "United Kingdom", airports: ["MAN"] },
];

export const resort = (name: string, rank: number, extra = {}) => ({
  rank,
  resort_id: `id-${name}`,
  name,
  country: "Austria",
  region: "Tyrol",
  altitude_base_m: 1500,
  nearest_airports: ["INN"],
  depth_cm: 80,
  temperature_c: -4,
  forecast_stable: true,
  historical_reliability_pct: 70,
  score: { total: 90 - rank, depth: 30, forecast: 25, historical: 17, qualitative: 15 },
  qualitative: { summary: `${name} has great snow`, sentiment: "positive", negative_keywords: [] },
  forecast_days: [
    { date: "2026-12-05", temp_max_c: -3, rain_sum_mm: 0, snowfall_sum_cm: 8 },
    { date: "2026-12-06", temp_max_c: -1, rain_sum_mm: 0, snowfall_sum_cm: 2 },
  ],
  webcam: { classification: "camera_offline", description: null, captured_at: null, image_url: null },
  ...extra,
});

export async function mockApi(page: Page, options: { onboarded?: boolean } = {}) {
  const prefs = {
    residence_city: "London",
    residence_country: "United Kingdom",
    preferred_airports: ["LHR", "LGW", "STN", "LTN", "LCY"],
    origin_airport: "LHR",
    excluded_airlines: [],
    mode: "sports",
    budget_total_gbp: null,
    email: null,
    telegram_chat_id: null,
    onboarded: options.onboarded ?? true,
  };
  const patches: unknown[] = [];
  const auth = { signedIn: false, csrfSeen: [] as (string | undefined)[] };

  // Registered first so it has the lowest priority: any API call a test forgot to mock fails
  // loudly instead of reaching whatever happens to be listening on the dev proxy target.
  await page.route("**/api/**", (route) =>
    route.fulfill({ status: 501, json: { detail: `Unmocked request: ${route.request().method()} ${route.request().url()}` } }),
  );

  await page.route("**/api/auth/me", (route) =>
    auth.signedIn
      ? route.fulfill({ json: { user_id: "u", is_admin: true, csrf_token: "csrf-1" } })
      : route.fulfill({ status: 401, json: { detail: "Invalid or missing bearer token." } }),
  );
  await page.route("**/api/auth/login", (route) => {
    if (route.request().postDataJSON().password !== "test-token") {
      return route.fulfill({ status: 401, json: { detail: "Incorrect password." } });
    }
    auth.signedIn = true;
    return route.fulfill({ json: { user_id: "u", is_admin: true, csrf_token: "csrf-1" } });
  });
  await page.route("**/api/auth/logout", (route) => {
    auth.signedIn = false;
    return route.fulfill({ json: { status: "logged_out" } });
  });

  await page.route("**/api/user/prefs", async (route) => {
    if (route.request().method() === "PATCH") {
      const patch = route.request().postDataJSON();
      auth.csrfSeen.push(route.request().headers()["x-csrf-token"]);
      patches.push(patch);
      Object.assign(prefs, patch);
      if (patch.residence_city) {
        const city = CITIES.find((c) => c.city === patch.residence_city)!;
        prefs.preferred_airports = city.airports;
        prefs.origin_airport = city.airports[0];
      }
    }
    await route.fulfill({ json: prefs });
  });
  await page.route("**/api/config", (route) =>
    route.fulfill({ json: { features: { booking_enabled: false }, telegram_bot_username: "SnowBot" } }),
  );
  await page.route("**/api/user/cities", (route) => route.fulfill({ json: CITIES }));
  await page.route("**/api/plans", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/dashboard/weekly", (route) =>
    route.fulfill({
      json: {
        mode: prefs.mode,
        residence_city: prefs.residence_city,
        origin_airports: prefs.preferred_airports,
        budget_total_gbp: null,
        run: { id: "r1", status: "complete", mode: prefs.mode, run_date: "2026-11-20", started_at: null, completed_at: null, resorts_checked: null, resorts_passed: null },
        last_updated: new Date().toISOString(),
        latest_attempt: null,
        partial_failure: false,
        errors: {},
        excluded: [
          { resort_id: "x", name: "Rainy Hill", country: "Austria", reason: "rain_in_forecast", reason_label: "Rain forecast", depth_cm: 60, temperature_c: 2 },
        ],
        resorts:
          prefs.mode === "sports"
            ? [resort("Kitzbuhel", 1), resort("Zermatt", 2)]
            : [resort("Hallstatt", 1)],
      },
    }),
  );
  await page.route("**/api/chat/session", (route) => route.fulfill({ json: { session_id: "sess-1" } }));
  // A reload resumes the stored chat session by asking for its history; a fresh start has none.
  await page.route("**/api/chat/session/*/history", (route) => route.fulfill({ status: 404, json: { detail: "Unknown chat session." } }));
  await page.route("**/api/chat/session/sess-1/end", (route) => route.fulfill({ json: { status: "closed" } }));
  await page.routeWebSocket("**/api/chat/session/sess-1/messages", (ws) => {
    ws.onMessage((raw) => {
      const message = JSON.parse(String(raw));
      if (message.content) {
        ws.send(JSON.stringify({ type: "token", content: "Kitzbuhel looks " }));
        ws.send(JSON.stringify({ type: "token", content: "best this week." }));
        ws.send(JSON.stringify({ type: "message_complete" }));
      }
    });
  });
  return { patches, auth, prefs };
}

export async function signIn(page: Page) {
  await page.goto("/");
  await page.getByLabel("Password").fill("test-token");
  await page.getByRole("button", { name: "Sign in" }).click();
}

// A plan that satisfies the API contract; responses are validated in the browser.
export const makePlan = (over: Record<string, unknown> = {}) => ({
  id: "11111111-1111-1111-1111-111111111111",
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
  total_estimated_gbp: "500",
  session_notes: null,
  status: "draft",
  delivery_errors: null,
  created_at: new Date().toISOString(),
  updated_at: null,
  ...over,
});

export const makeDetail = (over: Record<string, unknown> = {}) => ({
  resort: {
    id: "id-Kitzbuhel", name: "Kitzbuhel", country: "Austria", region: "Tyrol", mode: "sports",
    altitude_base_m: 1500, altitude_peak_m: 2000, piste_count: 233, lift_count: 57, nearest_airports: ["INN"], has_webcam: true,
  },
  run: { id: "r1", status: "complete", mode: "sports", run_date: "2026-11-20", started_at: null, completed_at: "2026-11-20T18:00:00Z", resorts_checked: 2, resorts_passed: 2 },
  outcome: "ranked", rank: 1, depth_cm: 80, temperature_c: -4, forecast_stable: true, historical_reliability_pct: 70,
  score: { total: 89, depth: 30, forecast: 25, historical: 17, qualitative: 15 },
  forecast_days: [
    { date: "2026-12-05", temp_max_c: -3, rain_sum_mm: 0, snowfall_sum_cm: 8 },
    { date: "2026-12-06", temp_max_c: -1, rain_sum_mm: 0, snowfall_sum_cm: 2 },
  ],
  reliability_by_year: { "2024": 72.5, "2025": 60 },
  excluded_reason: null, excluded_reason_label: null,
  qualitative_sources: [
    { source_type: "reddit", summary: "Great powder on the upper runs", sentiment: "positive", negative_keywords: ["icy"], created_at: "2026-11-19T10:00:00Z" },
  ],
  webcam_history: [
    { classification: "snow_good", description: "Fresh", captured_at: "2026-11-20T08:00:00Z", image_url: null },
  ],
  ...over,
});
