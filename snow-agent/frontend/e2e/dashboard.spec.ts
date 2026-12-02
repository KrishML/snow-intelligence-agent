import { expect, test } from "@playwright/test";
import { makePlan, mockApi, signIn } from "./mocks";

test("shows ranked resorts and switches mode and city", async ({ page }) => {
  const { patches } = await mockApi(page);
  await signIn(page);

  await expect(page.getByRole("article", { name: /Kitzbuhel rank 1/ })).toBeVisible();
  await expect(page.getByRole("article", { name: /Zermatt rank 2/ })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Home city" })).toHaveValue("London");
  for (const code of ["LHR", "LGW", "STN", "LTN", "LCY"]) {
    await expect(page.getByLabel(code, { exact: true })).toBeChecked();
  }

  await page.getByRole("button", { name: "Snow tourism" }).click();
  await expect(page.getByRole("article", { name: /Hallstatt rank 1/ })).toBeVisible();
  await expect(page.getByRole("article", { name: /Kitzbuhel/ })).toHaveCount(0);

  await page.getByRole("combobox", { name: "Home city" }).selectOption("Manchester");
  await expect(page.getByLabel("MAN", { exact: true })).toBeChecked();
  await expect(page.getByLabel("LHR", { exact: true })).toHaveCount(0);
  expect(patches).toEqual([{ mode: "tourism" }, { residence_city: "Manchester" }]);
});

test("rejects a wrong password, restores the session on reload and signs out", async ({ page }) => {
  const { auth } = await mockApi(page);
  await page.goto("/");
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText("Incorrect password.");

  await page.getByLabel("Password").fill("test-token");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("article", { name: /Kitzbuhel/ })).toBeVisible();
  expect(auth.signedIn).toBe(true);

  // Nothing credential-like is persisted; the cookie is the only session carrier.
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toContain("test-token");
  expect(stored).not.toContain("csrf-1");

  await page.reload();
  await expect(page.getByRole("article", { name: /Kitzbuhel/ })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Password")).toBeVisible();
});

test("an expired session returns to login and resumes on the same route", async ({ page }) => {
  const { auth } = await mockApi(page);
  await page.route("**/api/plans", (route) => route.fulfill({ json: [] }));
  await signIn(page);
  await page.getByRole("link", { name: "My plans" }).click();
  await expect(page.getByRole("heading", { name: "My plans" })).toBeVisible();

  auth.signedIn = false;
  await page.route("**/api/plans", (route) => route.fulfill({ status: 401, json: { detail: "expired" } }));
  await page.reload();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page).toHaveURL(/\/plans$/);

  await page.unroute("**/api/plans");
  await page.route("**/api/plans", (route) => route.fulfill({ json: [] }));
  await page.getByLabel("Password").fill("test-token");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "My plans" })).toBeVisible();
});

test("state-changing requests carry the CSRF token", async ({ page }) => {
  const { auth } = await mockApi(page);
  await signIn(page);
  await page.getByRole("button", { name: "Snow tourism" }).click();
  await expect(page.getByRole("article", { name: /Hallstatt/ })).toBeVisible();
  expect(auth.csrfSeen).toEqual(["csrf-1"]);
});

test("shows forecast sparkline and why resorts were excluded", async ({ page }) => {
  await mockApi(page);
  await signIn(page);
  const card = page.getByRole("article", { name: /Kitzbuhel rank 1/ });
  await card.getByText("Score breakdown").click();
  await expect(card.getByRole("img", { name: /Forecast\. 2026-12-05/ })).toBeVisible();

  await page.getByText(/other resort was excluded/).click();
  await expect(page.getByText("Rainy Hill")).toBeVisible();
  await expect(page.getByText("Rain forecast")).toBeVisible();
});

test("chat shows source chips and renders model text as safe markdown", async ({ page }) => {
  await mockApi(page);
  await page.routeWebSocket("**/api/chat/session/sess-1/messages", (ws) => {
    ws.onMessage(() => {
      ws.send(JSON.stringify({ type: "tool_call", name: "fetch_live_snow" }));
      ws.send(JSON.stringify({ type: "tool_result", name: "fetch_live_snow", source: "live", as_of: new Date().toISOString() }));
      ws.send(JSON.stringify({ type: "tool_result", name: "filter_results", source: "unavailable", as_of: null }));
      ws.send(
        JSON.stringify({
          type: "token",
          content: "**Deep** snow [bad](javascript:alert(1)) [ok](https://example.com) <img src=x onerror=alert(1)> ![t](https://evil.example/p.png)",
        }),
      );
      ws.send(JSON.stringify({ type: "message_complete" }));
    });
  });
  await signIn(page);
  await page.getByLabel("Message").fill("snow?");
  await page.getByRole("button", { name: "Send" }).click();

  const reply = page.getByRole("log", { name: "Conversation" });
  await expect(reply.getByText("Deep")).toBeVisible();
  await expect(reply.getByRole("link", { name: "ok" })).toHaveAttribute("href", "https://example.com");
  await expect(reply.locator("a[href^='javascript']")).toHaveCount(0);
  await expect(reply.locator("img")).toHaveCount(0);
  await expect(reply.getByLabel("Sources").getByText(/snow: Live · just now/)).toBeVisible();
  await expect(reply.getByLabel("Sources").getByText("rankings: Not available")).toBeVisible();
  // The finished reply is announced once through the live region.
  await expect(page.getByRole("status").filter({ hasText: "Deep snow bad" })).toHaveCount(1);
});

test("chat reconnects to the same session after a drop and retries the lost message", async ({ page }) => {
  await mockApi(page);
  let sessionsCreated = 0;
  let connections = 0;
  await page.route("**/api/chat/session", (route) => {
    sessionsCreated += 1;
    return route.fulfill({ json: { session_id: "sess-1" } });
  });
  await page.routeWebSocket("**/api/chat/session/sess-1/messages", (ws) => {
    connections += 1;
    const first = connections === 1;
    ws.onMessage(() => {
      if (first) {
        ws.send(JSON.stringify({ type: "token", content: "Partial rep" }));
        void ws.close({ code: 1006, reason: "network" });
        return;
      }
      ws.send(JSON.stringify({ type: "token", content: "Full reply." }));
      ws.send(JSON.stringify({ type: "message_complete" }));
    });
  });
  await signIn(page);
  await page.getByLabel("Message").fill("plan it");
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("log").getByText("Full reply.")).toBeVisible();
  await expect(page.getByText("Partial rep")).toHaveCount(0);
  await expect(page.getByRole("log").getByText("plan it")).toHaveCount(1);
  expect(sessionsCreated).toBe(1);
  expect(connections).toBe(2);
});

test("chat Stop cancels the running reply and keeps the partial text", async ({ page }) => {
  await mockApi(page);
  await page.routeWebSocket("**/api/chat/session/sess-1/messages", (ws) => {
    ws.onMessage(() => ws.send(JSON.stringify({ type: "token", content: "Thinking about" })));
  });
  await signIn(page);
  await page.getByLabel("Message").fill("long one");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Thinking about")).toBeVisible();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByText("Reply interrupted.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
  await expect(page.getByLabel("Message")).toBeEnabled();
});

test("shows the closest misses when no resort passes the gate", async ({ page }) => {
  await mockApi(page);
  await page.route("**/api/dashboard/weekly", (route) =>
    route.fulfill({
      json: {
        mode: "sports", residence_city: "London", origin_airports: ["LHR"], budget_total_gbp: null,
        run: { id: "r1", status: "complete", mode: "sports", run_date: "2026-11-20", started_at: null, completed_at: null, resorts_checked: 2, resorts_passed: 0 },
        last_updated: new Date().toISOString(), latest_attempt: null, partial_failure: false, errors: {}, resorts: [],
        excluded: [
          { resort_id: "1", name: "Rainy Hill", country: "AT", reason: "rain_in_forecast", reason_label: "Rain forecast", depth_cm: 60, temperature_c: 2 },
          { resort_id: "2", name: "Bare Peak", country: "CH", reason: "depth_below_threshold", reason_label: "Not enough snow depth", depth_cm: 5, temperature_c: -3 },
        ],
      },
    }),
  );
  await signIn(page);
  await expect(page.getByText("No resorts passed the snow gate")).toBeVisible();
  const misses = page.getByLabel("Closest misses");
  await expect(misses.getByText("Rainy Hill")).toBeVisible();
  await expect(misses.getByText("Not enough snow depth")).toBeVisible();
});

test("shows live run progress and only admins see Refresh", async ({ page }) => {
  await mockApi(page);
  let checked = 12;
  await page.route("**/api/dashboard/weekly", (route) =>
    route.fulfill({
      json: {
        mode: "sports", residence_city: "London", origin_airports: ["LHR"], budget_total_gbp: null,
        run: null, last_updated: null, partial_failure: false, errors: {}, resorts: [], excluded: [],
        latest_attempt: { id: "r2", status: "running", mode: "sports", run_date: "2026-12-02", started_at: null, completed_at: null, resorts_checked: checked, resorts_passed: null, resorts_total: 40 },
      },
    }),
  );
  await signIn(page);
  await expect(page.getByText("12 of 40 resorts checked")).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Run progress" })).toHaveAttribute("value", "12");
  await expect(page.getByRole("button", { name: "Refresh data" })).toBeDisabled();
  checked = 30;

  // A non-admin session never sees the Refresh action.
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user_id: "u", is_admin: false, csrf_token: "csrf-1" } }),
  );
  await page.reload();
  await expect(page.getByText(/resorts checked|resorts\)/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh data" })).toHaveCount(0);
});

test("compares two plans from the plans list", async ({ page }) => {
  await mockApi(page);
  const a = makePlan({ id: "aaaaaaaa-1111-1111-1111-111111111111" });
  const b = makePlan({ id: "bbbbbbbb-1111-1111-1111-111111111111", plan_number: 2, resort_name: "Verbier", total_estimated_gbp: "650", status: "cancelled" });
  await page.route("**/api/plans", (route) => route.fulfill({ json: [a, b] }));
  await page.route("**/api/plans/compare**", (route) =>
    route.fulfill({ json: { plans: [a, b], differing_fields: ["resort_name", "total_estimated_gbp", "status"] } }),
  );
  await signIn(page);
  await page.getByRole("link", { name: "My plans" }).click();
  await expect(page.getByRole("heading", { name: "My plans" })).toBeVisible();
  await page.getByRole("checkbox", { name: /Select plan 1/ }).check();
  await page.getByRole("checkbox", { name: /Select plan 2/ }).check();
  await page.getByRole("button", { name: /Compare selected \(2\)/ }).click();

  await expect(page.getByRole("heading", { name: "Compare plans" })).toBeVisible();
  const total = page.getByRole("row", { name: /Estimated total/ });
  await expect(total).toContainText("(differs)");
  await expect(total).toContainText("£650.00");
  await expect(page.getByRole("row", { name: /Outbound/ })).not.toContainText("(differs)");
});

test("chat streams a reply", async ({ page }) => {
  await mockApi(page);
  await signIn(page);

  await page.getByLabel("Message").fill("Where is best?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("log").getByText("Kitzbuhel looks best this week.")).toBeVisible();
  await expect(page.getByText("Where is best?")).toBeVisible();
});

test("chat renders a draft plan card with itemised totals and no booking claim", async ({ page }) => {
  await mockApi(page);
  await page.unroute("**/api/chat/session/sess-1/messages");
  await page.routeWebSocket("**/api/chat/session/sess-1/messages", (ws) => {
    ws.onMessage(() => {
      ws.send(JSON.stringify({ type: "tool_call", name: "create_plan_artifact" }));
      ws.send(
        JSON.stringify({
          type: "plan_card",
          plan: {
            id: "p1",
            session_id: "sess-1",
            resort_id: "id-Kitzbuhel",
            resort_name: "Kitzbuhel",
            outbound_date: "2026-12-04",
            return_date: "2026-12-06",
            flight_option: {},
            hotel_option: {},
            flight_total_gbp: "120.00",
            hotel_total_gbp: "300.00",
            total_estimated_gbp: "420.00",
            session_notes: null,
            status: "draft",
            created_at: "2026-11-20T00:00:00Z",
          },
        }),
      );
      ws.send(JSON.stringify({ type: "message_complete" }));
    });
  });
  await signIn(page);

  await page.getByLabel("Message").fill("Plan it");
  await page.getByRole("button", { name: "Send" }).click();
  const card = page.getByRole("article", { name: "Trip plan" });
  await expect(card).toContainText("£420.00");
  await expect(card).toContainText("£120.00");
  await expect(card).toContainText("No booking or payment has been made");
});

test("shows an empty state when no run has completed", async ({ page }) => {
  await mockApi(page);
  await page.route("**/api/dashboard/weekly", (route) =>
    route.fulfill({
      json: {
        mode: "sports",
        residence_city: "London",
        origin_airports: ["LHR"],
        budget_total_gbp: null,
        run: null,
        last_updated: null,
        latest_attempt: null,
        partial_failure: false,
        errors: {},
        resorts: [],
        excluded: [],
      },
    }),
  );
  await signIn(page);
  await expect(page.getByText(/No completed winter sports run yet/)).toBeVisible();
});

test("shows an actionable error when the API fails", async ({ page }) => {
  await mockApi(page);
  await page.route("**/api/dashboard/weekly", (route) =>
    route.fulfill({ status: 400, json: { detail: "bad request" } }),
  );
  await signIn(page);
  await expect(page.getByRole("alert").filter({ hasText: "Could not load results: bad request" })).toBeVisible();
});

test("plans page lists plans and opens a detail view with calendar export", async ({ page }) => {
  await mockApi(page);
  const plan = makePlan();
  await page.route("**/api/plans", (route) => route.fulfill({ json: [plan] }));
  await page.route(`**/api/plans/${plan.id}`, (route) => route.fulfill({ json: plan }));
  await signIn(page);

  await page.getByRole("link", { name: "My plans" }).click();
  await expect(page.getByRole("heading", { name: "My plans" })).toBeVisible();
  await page.getByRole("link", { name: /#1.*Zermatt|Zermatt.*£500/ }).click();
  await expect(page.getByRole("article", { name: "Trip plan" })).toContainText("£500.00");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Add to calendar/ }).click();
  expect((await download).suggestedFilename()).toBe("snow-trip-2026-12-04.ics");
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test("chat is opened from the header and nothing overflows", async ({ page }) => {
    await mockApi(page);
    await signIn(page);

    await expect(page.getByRole("article", { name: /Kitzbuhel/ })).toBeVisible();
    await expect(page.getByLabel("Message")).toHaveCount(0);
    await page.getByRole("button", { name: "Chat", exact: true }).click();
    await expect(page.getByLabel("Message")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});
