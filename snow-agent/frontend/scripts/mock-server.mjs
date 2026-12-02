// A stand-in API with realistic data, for looking at or demoing the UI without the backend.
//   npm run dev:mock      then open http://localhost:5173  (password: demo)
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { WebSocketServer } from "ws";

const PORT = Number(process.env.MOCK_PORT ?? 8099);
const PASSWORD = "demo";
const CSRF = "mock-csrf";
const now = () => new Date().toISOString();
const ago = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString();

const prefs = {
  residence_city: "London", residence_country: "United Kingdom",
  preferred_airports: ["LHR", "LGW"], origin_airport: "LHR", excluded_airlines: [],
  mode: "sports", budget_total_gbp: "900.00", email: null, telegram_chat_id: null, onboarded: true,
};
const cities = [
  { city: "London", country: "United Kingdom", airports: ["LHR", "LGW", "STN", "LTN", "LCY"] },
  { city: "Manchester", country: "United Kingdom", airports: ["MAN"] },
  { city: "Edinburgh", country: "United Kingdom", airports: ["EDI"] },
];

const days = (snow) =>
  snow.map((cm, i) => ({
    date: new Date(Date.now() + (i + 1) * 86_400_000).toISOString().slice(0, 10),
    temp_max_c: [-6, -4, -2, -5, -7][i], rain_sum_mm: 0, snowfall_sum_cm: cm,
  }));

const resort = (rank, name, country, region, base, depth, temp, stable, rel, scores, snow, summary, cam) => ({
  rank, resort_id: `id-${name.toLowerCase()}`, name, country, region, altitude_base_m: base,
  nearest_airports: country === "Austria" ? ["INN", "SZG"] : country === "Switzerland" ? ["ZRH", "GVA"] : ["GNB", "LYS"],
  depth_cm: depth, temperature_c: temp, forecast_stable: stable, historical_reliability_pct: rel,
  forecast_days: days(snow),
  score: { total: scores.reduce((a, b) => a + b, 0), depth: scores[0], forecast: scores[1], historical: scores[2], qualitative: scores[3] },
  qualitative: summary ? { summary, sentiment: "positive", negative_keywords: rank === 3 ? ["icy patches"] : [] } : null,
  webcam: { classification: cam, description: null, captured_at: ago(20), image_url: cam === "camera_offline" ? null : `/api/dashboard/webcams/${name.toLowerCase()}` },
});
const resorts = [
  resort(1, "Kitzbuhel", "Austria", "Tyrol", 762, 95, -5, true, 74, [30, 27, 18, 16], [12, 8, 3, 0, 5], "Fresh powder on the upper runs, lifts all open.", "snow_good"),
  resort(2, "Zermatt", "Switzerland", "Valais", 1608, 120, -8, true, 88, [30, 25, 22, 14], [6, 10, 4, 2, 0], "Excellent base, glacier skiing in great shape.", "snow_good"),
  resort(3, "Val Thorens", "France", "Savoie", 2300, 110, -9, false, 91, [30, 18, 23, 12], [0, 2, 9, 14, 3], "Deep base but wind affecting upper lifts.", "snow_poor"),
  resort(4, "Saalbach", "Austria", "Salzburgerland", 1003, 70, -3, true, 61, [26, 24, 15, 13], [4, 4, 0, 0, 6], null, "camera_offline"),
];
const excluded = [
  { resort_id: "x1", name: "Chamonix", country: "France", reason: "rain_in_forecast", reason_label: "Rain forecast", depth_cm: 55, temperature_c: 1 },
  { resort_id: "x2", name: "Innsbruck Nordkette", country: "Austria", reason: "depth_below_threshold", reason_label: "Not enough snow depth", depth_cm: 18, temperature_c: -1 },
  { resort_id: "x3", name: "Garmisch", country: "Germany", reason: "warm_temperature_forecast", reason_label: "Warm temperatures forecast", depth_cm: 42, temperature_c: 4 },
];

const plan = (n, name, status, outbound, total, flight, hotel, over = {}) => ({
  id: randomUUID(), plan_number: n, forked_from_id: null, session_id: "s", resort_id: `id-${name.toLowerCase()}`, resort_name: name,
  outbound_date: outbound, return_date: new Date(Date.parse(outbound) + 3 * 86_400_000).toISOString().slice(0, 10),
  flight_option: { currency: "GBP", total_gbp: flight }, hotel_option: { currency: "GBP", total_gbp: hotel },
  flight_total_gbp: flight, hotel_total_gbp: hotel, total_estimated_gbp: total, session_notes: null, status,
  delivery_errors: null, created_at: ago(n === 1 ? 200 : 20), updated_at: null, ...over,
});
const plans = [
  plan(2, "Zermatt", "draft", "2026-12-18", "742.00", "212.00", "530.00"),
  plan(1, "Kitzbuhel", "cancelled", "2026-12-11", "655.00", "180.00", "475.00"),
];

const runBase = { id: "run-1", status: "complete", mode: "sports", run_date: new Date().toISOString().slice(0, 10), started_at: ago(30), completed_at: ago(29), resorts_checked: 40, resorts_passed: 4 };
const weekly = () => ({
  mode: prefs.mode, residence_city: prefs.residence_city, origin_airports: prefs.preferred_airports,
  budget_total_gbp: prefs.budget_total_gbp, run: runBase, last_updated: ago(29), latest_attempt: null,
  partial_failure: false, errors: {}, resorts, excluded,
});
const detail = (id) => {
  const r = resorts.find((x) => x.resort_id === id);
  if (!r) return null;
  return {
    resort: { id, name: r.name, country: r.country, region: r.region, mode: "sports", altitude_base_m: r.altitude_base_m, altitude_peak_m: r.altitude_base_m + 1100, piste_count: 180, lift_count: 52, nearest_airports: r.nearest_airports, has_webcam: true },
    run: runBase, outcome: "ranked", rank: r.rank, depth_cm: r.depth_cm, temperature_c: r.temperature_c, forecast_stable: r.forecast_stable,
    historical_reliability_pct: r.historical_reliability_pct, score: r.score, forecast_days: r.forecast_days,
    reliability_by_year: { 2022: 70, 2023: 58.5, 2024: 81, 2025: 76.5, 2026: 79 },
    excluded_reason: null, excluded_reason_label: null,
    qualitative_sources: r.qualitative ? [
      { source_type: "reddit", summary: r.qualitative.summary, sentiment: "positive", negative_keywords: r.qualitative.negative_keywords, created_at: ago(40) },
      { source_type: "official", summary: "Resort report: 80% of pistes open, grooming overnight.", sentiment: "neutral", negative_keywords: [], created_at: ago(30) },
    ] : [],
    webcam_history: [
      { classification: r.webcam.classification, description: "Clear view of the base area", captured_at: ago(20), image_url: r.webcam.image_url },
      { classification: "snow_good", description: null, captured_at: ago(44), image_url: r.webcam.image_url },
    ],
  };
};

const REPLY = [
  "**Kitzbuhel** looks best this weekend: about 95 cm base, stable forecast and fresh snow on Saturday.\n\n",
  "- Zermatt has the deepest base (120 cm)\n- Val Thorens is deep but the forecast is unsettled\n\n",
  "Want me to plan a trip to one of them?",
];

const json = (res, status, body, headers = {}) => {
  res.writeHead(status, { "Content-Type": "application/json", ...headers });
  res.end(JSON.stringify(body));
};
const readBody = (req) =>
  new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => resolve(data ? JSON.parse(data) : {}));
  });

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const path = url.pathname;
  const signedIn = (req.headers.cookie ?? "").includes("mock_session=1");
  const session = { user_id: "u1", is_admin: true, csrf_token: CSRF };

  if (path === "/api/auth/login" && req.method === "POST") {
    const body = await readBody(req);
    if (body.password !== PASSWORD) return json(res, 401, { detail: "Incorrect password." });
    return json(res, 200, session, { "Set-Cookie": "mock_session=1; Path=/; HttpOnly; SameSite=Strict" });
  }
  if (path === "/api/auth/logout") return json(res, 200, { status: "logged_out" }, { "Set-Cookie": "mock_session=; Path=/; Max-Age=0" });
  if (!signedIn) return json(res, 401, { detail: "Invalid or missing bearer token." });

  if (path === "/api/auth/me") return json(res, 200, session);
  if (path === "/api/config") return json(res, 200, { features: { booking_enabled: false }, telegram_bot_username: "SnowIntelBot" });
  if (path === "/api/user/prefs") {
    if (req.method === "PATCH") {
      const patch = await readBody(req);
      Object.assign(prefs, patch);
      if (patch.residence_city) {
        const city = cities.find((c) => c.city === patch.residence_city);
        prefs.residence_country = "United Kingdom";
        prefs.preferred_airports = city.airports.slice(0, 2);
        prefs.origin_airport = prefs.preferred_airports[0];
      }
    }
    return json(res, 200, prefs);
  }
  if (path === "/api/user/cities") return json(res, 200, cities);
  if (path === "/api/user/telegram-link") return json(res, 200, { code: "DEMO42", expires_in_seconds: 600 });
  if (path === "/api/dashboard/weekly") return json(res, 200, weekly());
  const resortMatch = path.match(/^\/api\/dashboard\/resorts\/(.+)$/);
  if (resortMatch) {
    const found = detail(resortMatch[1]);
    return found ? json(res, 200, found) : json(res, 404, { detail: "Resort not found." });
  }
  if (path.startsWith("/api/dashboard/webcams/")) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ec5e8"/><stop offset="1" stop-color="#e6f1fb"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><polygon points="0,140 70,60 130,115 190,40 260,120 320,80 320,180 0,180" fill="#f4f8fc"/><polygon points="190,40 170,70 190,62 205,72" fill="#cfdbe8"/><polygon points="0,150 90,120 160,150 240,125 320,155 320,180 0,180" fill="#ffffff"/></svg>`;
    res.writeHead(200, { "Content-Type": "image/svg+xml" });
    return res.end(svg);
  }
  if (path === "/api/dashboard/refresh") return json(res, 202, { run_id: "run-2", estimated_completion_at: now() });
  if (path === "/api/plans") return json(res, 200, plans);
  if (path === "/api/plans/compare") {
    const ids = url.searchParams.getAll("ids");
    const picked = ids.map((id) => plans.find((p) => p.id === id)).filter(Boolean);
    const fields = ["resort_name", "outbound_date", "return_date", "flight_total_gbp", "hotel_total_gbp", "total_estimated_gbp", "status"];
    return json(res, 200, { plans: picked, differing_fields: fields.filter((f) => new Set(picked.map((p) => String(p[f]))).size > 1) });
  }
  const planMatch = path.match(/^\/api\/plans\/([^/]+)(\/fork)?$/);
  if (planMatch) {
    const found = plans.find((p) => p.id === planMatch[1]);
    if (!found) return json(res, 404, { detail: "Plan not found." });
    if (planMatch[2]) {
      const copy = { ...found, id: randomUUID(), plan_number: plans.length + 1, forked_from_id: found.id, status: "draft", created_at: now() };
      plans.unshift(copy);
      return json(res, 201, copy);
    }
    if (req.method === "DELETE") found.status = "cancelled";
    return json(res, 200, found);
  }
  if (path === "/api/chat/session") return json(res, 200, { session_id: "mock-session" });
  if (/^\/api\/chat\/session\/[^/]+\/history$/.test(path)) return json(res, 404, { detail: "Unknown chat session." });
  if (/^\/api\/chat\/session\/[^/]+\/end$/.test(path)) return json(res, 200, { status: "ended" });
  json(res, 404, { detail: "Not found." });
});

const sockets = new WebSocketServer({ noServer: true });
server.on("upgrade", (req, socket, head) => {
  if (!/\/api\/chat\/session\/[^/]+\/messages$/.test(req.url)) return socket.destroy();
  sockets.handleUpgrade(req, socket, head, (ws) => {
    ws.on("message", async (raw) => {
      const message = JSON.parse(String(raw));
      if (!message.content) return;
      const send = (event) => ws.readyState === 1 && ws.send(JSON.stringify(event));
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      send({ type: "tool_call", name: "filter_results" });
      await wait(500);
      send({ type: "tool_result", name: "filter_results", source: "weekly_run", as_of: ago(29) });
      send({ type: "tool_result", name: "fetch_live_snow", source: "live", as_of: now() });
      for (const part of REPLY) {
        for (const word of part.split(/(?<= )/)) {
          send({ type: "token", content: word });
          await wait(35);
        }
      }
      send({ type: "message_complete" });
    });
  });
});

server.listen(PORT, () => console.log(`Mock API on http://localhost:${PORT} (password: ${PASSWORD})`));
