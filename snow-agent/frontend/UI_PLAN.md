# Snow Agent UI: Review and Release-Ready Plan

Reviewed 2 December 2026 against the existing UI plan and the main action plan (milestones M3 to M9). Task IDs use a U prefix. Effort is rough and given in weekend-sized chunks (W = about 6 to 8 focused hours).

## 1. Verdict

The scaffolding is real and the stack choices are sound: Vite, React 18, TypeScript, TanStack Query, Zustand, Tailwind, Vitest and Playwright. Keep them. Most of your P0 list is right. Six things need to change before this is release-ready:

1. **Auth is the main risk.** A login that accepts any string, with the token kept in localStorage, exposes the session to script injection, and the chat renders model and scraped text. Move to a cookie session (U1).
2. **The booking flow is underspecified.** It needs its own route and context, a re-priced summary with a price-lock countdown, 3D Secure, double-submit protection, a message for every backend status, and a path for assisted plans that are booked outside the app.
3. **The plan predates the new product behaviour:** the mid-week run with a target-weekend toggle and confidence labels, anytime chat with source and age chips, and plan history with fork.
4. **Items filed as polish are core:** plan history, the forecast view, why a resort was excluded, empty states and onboarding.
5. **Release hardening is missing:** accessibility, a performance budget, security headers, frontend error tracking, cross-browser tests and API contract checks.
6. **Deployment should use a reverse proxy,** not FastAPI StaticFiles, because booking traffic must route to a separate service on the same origin.

## 1a. Implementation status

Last updated 2 December 2026, after the first real-stack demo check. Each task table below has a Status column; the same applies to the backend needs (section 5) and the decisions (section 8). **Done** describes implemented scope, not necessarily every original acceptance criterion; see each row for verification and limitations. **Partial** means some work remains.

| Area | Done | Partial | Not started |
| --- | --- | --- | --- |
| U-A Foundation and safety | U1, U2, U3, U4, U8 | U5, U6, U7 | none |
| U-B Dashboard | U11 to U18 | none | U9, U10 |
| U-C Onboarding and settings | U19, U20, U22 | U21 | none |
| U-D Chat | U23 to U27, U29, U30 | U28 | U31 |
| U-E Plans | U32, U35, U36 | U33, U34 | none |
| U-F Booking UI (R2) | none | none | U37 to U43 |
| U-G Release hardening | none | U44, U45, U46, U48, U50 | U47, U49 |
| U-H Polish | none | none | U51 to U54 |

### DONE

- **Foundation:** cookie session login with CSRF (U1), reverse proxy with security headers and CSP (U2), generated API types with response validation (U3), request IDs and error handling (U4), design tokens (U8).
- **Dashboard:** excluded-resorts drawer and empty states with closest misses (U11, U12), compact mobile card (U13), forecast chart (U14), webcam states (U15), live run progress (U16), resort detail page (U17), resort comparison (U18).
- **Onboarding and settings:** first-run onboarding (U19), Telegram linking (U20), mobile preferences summary (U22).
- **Chat:** reconnect and resume (U23), safe markdown (U24), source and age chips (U25), Stop, retry and limits (U26), starter prompts (U27), mobile bottom sheet (U29), accessible streaming and focus handling (U30).
- **Plans:** plans list (U32), plan comparison (U35), copy summary and calendar export (U36).
- **Demo verification:** the rebuilt Compose stack and database migrations ran locally; a no-mock smoke test passed on Chromium and WebKit for login, dashboard, plans, settings and chat (part of U50). A separate mock preview is available for UI checks.

### TO DO

- **Finish the partial items:**
  - U5: a chat skeleton.
  - U6: error reporting and a booking boundary.
  - U7: use the feature flag in the UI.
  - U21: run schedule, notification preferences, payment status and data export or delete (the backend does not support these yet).
  - U28: an as-of date on the chat plan card.
  - U33: snow conditions then versus now on the plan page.
  - U34: re-pricing a forked plan.
  - U44: a manual screen reader pass and reduced-motion handling.
  - U45: Lighthouse runs.
  - U46: a run behind real TLS.
  - U48: MSW tests, visual snapshots and a sandbox booking test once booking exists.
  - U50: version stamp, staging environment and rollback rehearsal (the local no-mock smoke test is done).
- **Not started, can be done now:** U47 frontend error tracking with source maps and web vitals, U49 real-device pass, and U-H polish (U51 dark mode, U52 PWA, U53 map view, U54 print view).
- **Blocked on a decision or backend work:** U9 and U10 (target-weekend toggle, confidence and watch badges; needs the mid-week run behaviour decided), and U31 (feedback; needs the feedback task T9.4).
- **R2 booking UI (U37 to U43):** waits for the backend sandbox rehearsal (T4.12) and the red-team run (T9.14).

### Demo and initial-release readiness

- **Prepared demo:** the real local stack is suitable for a guided demo of the implemented dashboard, chat, plans and settings. The mock preview uses synthetic data and canned chat replies.
- **Not ready for independent users:** login and preferences currently use a shared identity; separate accounts and a production security review, deployment with TLS, observability, a staging and rollback process, and real-device checks remain necessary.
- **Live integration gaps:** the first real run encountered RSS timeouts, missing Reddit credentials and a delivery error; webcams were offline. Telegram and email delivery were not configured, and live plan creation was not validated without Amadeus credentials. Recheck these before relying on them in a demo.

## 2. Changes to the existing plan

| Original item | Change | Why |
| --- | --- | --- |
| P0-1 Skeletons | Keep; add empty and error states and match final layout | skeletons alone leave the no-result case blank |
| P0-2 Login token | Replace with cookie session login (U1) | tokens in localStorage can be stolen by script injection |
| P0-3 WebSocket reconnect | Keep; also resume the same session, reconnect on tab visible and browser online, add jitter, add a Stop button | mobile browsers suspend sockets in background tabs |
| P0-4 Mobile card | Keep; make the compact card the default design (U13) | you will check this on your phone |
| P0-5 Docker and static serving | Use a reverse proxy (Caddy or nginx): /api and WebSocket to the app, /booking to the booking service, the rest to dist with SPA fallback | one origin, no CORS, booking routing stays out of the chat service |
| P1-6 Booking flow | Own route, summary endpoint, Stripe Payment Element, 3D Secure, idempotency, full status map (section 6) | the spec requires a separate UI context and explicit consent |
| P1-7 Webcam errors | Keep; four distinct states plus capture time (U15) | camera offline and not yet captured mean different things |
| P1-8 Run progress | Keep; show resorts checked of total if the API exposes it | polling every 5 seconds is fine |
| P1-9 Settings | Link Telegram by deep link and link code, not a typed chat ID; add run schedule, excluded airlines, payment method status | typing a chat ID is error prone |
| P1-10 Error boundaries | Keep, and also validate responses with zod (U3) | boundaries catch crashes; validation prevents them |
| P2-11 Dark mode | Define colour tokens now, switch later (U8, U51) | avoids rework |
| P2-12, 13 Detail and forecast | Move the forecast sparkline to the first release (U14) | the Wednesday run scores the trip window, so the forecast is the decision |
| P2-14 Plan history | Move to the first release and add fork (U32 to U35) | required by plan referencing (M8c) |
| P2-15 Accessibility | Continuous from day one with an axe check in CI (U44) | retrofitting is costly |

## 3. Routes and layout

| Route | Purpose |
| --- | --- |
| /login | cookie session login |
| /onboarding | first-run setup |
| / | dashboard for the selected target weekend |
| /resort/:id | resort detail and compare |
| /plans and /plans/:id | plan history and detail |
| /book/:planId | booking summary and payment (separate from chat) |
| /bookings/:id | live booking status and receipt |
| /settings | account, schedule, notifications, payment |

Chat stays a persistent panel on desktop and a bottom sheet on mobile, available on every route except the booking pages.

## 4. Build plan

Two releases. **R1 Brief and Chat** is read-only and moves no money: U-A to U-E plus hardening. **R2 Booking** ships U-F only after the backend sandbox rehearsal (T4.12) and a clean red-team run (T9.14).

### U-A. Foundation and safety (W1-W2)

| ID | Task | Done when | Status |
| --- | --- | --- | --- |
| U1 | Cookie session login: httpOnly, Secure, SameSite=Strict cookie, CSRF token on state-changing calls, invalid-credential and rate-limited states, logout | no credential in localStorage or the bundle; a 401 redirects to login and returns to the original route | **Done.** Backend login, me and logout with a signed httpOnly, SameSite=Strict cookie and CSRF token; login rate limit; 401 returns to login on the same route. Sessions are stateless, so logout cannot revoke a stolen cookie before it expires. |
| U2 | Reverse proxy and static serving with SPA fallback and cache headers (hashed assets immutable, index.html no-cache); Vite dev proxy mirrors it | docker compose up serves the full app on one origin | **Done.** Caddy container serving the built UI with SPA fallback, immutable hashed assets and no-cache HTML, proxying `/api` (including the WebSocket) to the app and `/booking` to the booking service. Tested locally with the real Compose stack. Uses a new `edge_net` so the app and booking service still share no network. Not tried with a real domain and TLS. |
| U3 | Generate TypeScript types from the FastAPI OpenAPI schema and validate responses with zod at the boundary | a malformed response shows an error panel and drift fails CI | **Done.** Response models in the backend feed `frontend/openapi.json`; types are generated into `src/api/schema.d.ts` (via an isolated `tools/codegen`, since the generator needs TypeScript 5); zod validators checked against those types at compile time; every API call validates its response. CI fails on a stale snapshot, stale generated types or a mismatch. The chat WebSocket events are not validated. |
| U4 | Global error handling: typed errors, 429 with Retry-After, offline banner, retry buttons, a request ID header on every call (T9.6) | each case has a component test | **Done.** Typed errors, 429 with Retry-After, network errors, offline banner, retry rules, and an `X-Request-ID` on every call that the backend logs and echoes; server errors quote the first 8 characters as a reference. Retry buttons exist for chat and error boundaries, not on every panel. |
| U5 | Skeletons for the dashboard, chat, preferences and plans, matching the final layout | no layout shift on load | **Partial.** Resort grid, preferences bar, plans list and plan detail. Chat has no skeleton. |
| U6 | Error boundaries around the resort grid, chat, plans and booking with a reload action and an error report | a forced throw shows the fallback | **Partial.** Boundaries around the resort list, chat and plans pages with a Try again action. No error reporting; no booking boundary yet. |
| U7 | Runtime config and feature flags from the backend, including booking enabled (kill switch T4.10) | the booking button is hidden with an explanation when disabled | **Partial.** Backend `GET /api/config` with `booking_enabled` done. No UI consumes it yet. |
| U8 | Design tokens for colour, spacing and type as CSS variables used by Tailwind, contrast pairs checked | no hard-coded colours in components | **Done.** Colours are CSS variables in `src/index.css`, mapped into Tailwind, with no hard-coded palette colours or hex values left in components (a test enforces this). Every text and background pair is tested for WCAG AA contrast. No dark theme yet (U51). |

### U-B. Dashboard (W2-W4)

| ID | Task | Done when | Status |
| --- | --- | --- | --- |
| U9 | Target-weekend toggle (this weekend, next weekend) driven by target\_weekend and run\_kind; run time and data age on every view | switching changes the list and labels | Not started. Blocked: needs target\_weekend and run\_kind in the run and the API. |
| U10 | Confidence and watch badges for next-weekend results; Thursday change badge showing score movement and gate failures since Wednesday | a forced degraded resort shows the badge | Not started. Blocked: needs confidence, watch and change fields from the backend. |
| U11 | Excluded drawer: every resort that failed the gate with its reason in plain language (depth, rain, temperature, no open runs, out of season) | reasons match the stored gate\_failure\_reason values | **Done.** `excluded` list with reason code and plain-language label in the API; drawer on the dashboard. |
| U12 | Empty states: no resort passes the gate (show the closest misses and why), no run yet, run failed, stale data | each state has a test | **Done.** No run yet, no resort passes (now with a closest-misses list of the three deepest excluded resorts and why), failed run, partial failure and stale data states. |
| U13 | Compact mobile resort card: score, depth, forecast badge and one webcam image above the fold; the breakdown expands on tap | readable at 360 px with no horizontal scroll | **Done.** Compact card with score, depth, forecast badge and webcam; breakdown collapsed. Checked at 390 px, not specifically at 360 px. |
| U14 | Forecast sparkline for the trip window (temperature and snowfall per day) as inline SVG with no chart library | renders from forecast\_detail | **Done.** Inline SVG from `forecast_days` (snowfall bars, max temperature line) with a text alternative. |
| U15 | Webcam states: image, camera offline, not captured this run, failed to load; capture time on every image | four distinct states in tests | **Done.** Image, camera offline, not captured this run and failed to load, with capture time. Images load as same-origin requests using the session cookie. |
| U16 | Run progress: a progress bar while running, polling every 5 seconds, refresh disabled during a run, handle the admin-only 403 | progress ends in done or failed | **Done.** The runner now records `resorts_checked` after every resort, so the dashboard shows a determinate progress bar and "N of M resorts checked", polling every 5 seconds. Refresh is disabled during a run and only shown to admin sessions (the session reports `is_admin`). `resorts_checked` now counts every resort attempted, including ones whose data fetch failed. |
| U17 | Resort detail route: full forecast, reliability by year, qualitative sources with dates, webcam history, and a Plan this trip button that opens chat with the resort pre-filled | deep link works | **Done.** `/resort/:id` shows conditions, a full forecast chart and table, reliability by year, qualitative reports with dates, webcam history, and why the resort was excluded. Plan this trip opens `/?ask=...`, which opens chat with the text pre-filled. Backed by new `GET /api/dashboard/resorts/{id}`. |
| U18 | Compare view for two or three resorts | matches compare\_destinations output | **Done.** Tick two or three resort cards, then Compare resorts: a side-by-side table with the best value marked per scored row. It reuses the dashboard data, so it only compares resorts in the latest top results. There was no `compare_destinations` tool in the code to match against. |

### U-C. Onboarding and settings (W3-W4)

| ID | Task | Done when | Status |
| --- | --- | --- | --- |
| U19 | First-run onboarding: mode, budget, home city and airports, email, Telegram link | a new account reaches the dashboard in under a minute | **Done.** First-run users are redirected to `/onboarding` (mode, budget, home city and airports, email, Telegram link) and reach the dashboard with one button. An `onboarded` flag is stored on the user's preferences (migration 0009, existing users backfilled). Not timed with real users. |
| U20 | Telegram linking through the link-code API and a t.me deep link; show linked status | no chat ID typed by hand | **Done.** Link code from `POST /api/user/telegram-link`, shown as a `t.me` deep link when `TELEGRAM_BOT_USERNAME` is set (otherwise a `/start code` instruction); the page polls until the bot links the chat; Unlink supported. Tested against mocks, not a live bot. |
| U21 | Settings page: email, run schedule (D7), excluded airlines, notification preferences, payment method status, data export and delete | each setting persists and shows a saved state | **Partial.** `/settings` saves mode, city, airports, budget, email and airlines to avoid, with saved or error feedback, and manages Telegram. Not built because the backend has no support yet: run schedule, notification preferences, payment method status, data export and delete. |
| U22 | On mobile the preferences bar becomes a compact summary that opens settings | no cramped controls at 360 px | **Done.** Below the small breakpoint the preferences bar becomes a one-line summary with a Change link to settings; checked at 360 px with no horizontal scroll. The check also found and fixed a header overflow at that width. |

### U-D. Chat (W3-W6, aligned with M8b)

| ID | Task | Done when | Status |
| --- | --- | --- | --- |
| U23 | Reconnect: exponential backoff with jitter for three attempts, then a button; also reconnect on tab visible and browser online; resume the same session id and dedupe events | a forced disconnect resumes without duplicate messages | **Done.** Backoff with jitter (3 attempts, then a button), reconnect on tab visible and online, same session resumed after a drop or reload. No event IDs: the server does not replay events, so an unfinished turn is retried instead. |
| U24 | Sanitised markdown rendering with react-markdown and a sanitiser: no raw HTML, link scheme allowlist, no remote images (T9.9) | XSS test strings render as plain text | **Done.** react-markdown with raw HTML skipped, http, https and mailto links only, no remote images. Unit and browser tests use hostile strings. |
| U25 | Source and age chips on tool results: live with its age, from Wednesday's run, untracked place, not available | every current fact shows a chip | **Done.** `tool_result` events carry source and timestamp; chips show live, weekly run, webcam or not available with age. |
| U26 | Tool status line, Stop button, retry for a failed message, send disabled while streaming, message length limit | each covered by a test | **Done.** Tool status line, Stop, Retry for a cut-off reply, send disabled while streaming, 2000-character limit enforced in the UI and on the server. |
| U27 | Starter prompts and a scope hint (resorts, weather, snow, plans); out-of-scope replies shown plainly | the empty chat shows prompts | **Done.** Starter prompts and scope hint in the empty chat. |
| U28 | Plan cards in chat for new and fetched older plans using one PlanCard, with as of dates on stored prices | an old plan shows a stale price label | **Partial.** One PlanCard is used in chat and on the plan page, and the plan page shows a stale-price label. The chat card has no as-of date. |
| U29 | Mobile chat as a bottom sheet with focus trap and safe-area insets | the keyboard does not cover the input on iOS Safari | **Done** in Chromium and WebKit desktop engines; not tried on a real phone. Below the large breakpoint, chat opens as a Radix Dialog bottom sheet with a focus trap, Escape to close, safe-area padding, and sizing to the visual viewport so the on-screen keyboard cannot cover the input (verified by simulating a shrunk viewport, not a real iOS keyboard). The conversation lives in the dashboard, so closing the sheet does not end it. |
| U30 | Accessibility for streaming: aria-live announces the completed reply rather than every token; focus management on open and close | screen reader script passes | **Done.** The finished reply is announced once through a hidden live region while the log stays silent; on open, focus moves into the sheet and is trapped; on close (Escape or Close) it returns to the Chat button. One manual screen reader pass is still outstanding (see U44). |
| U31 | Thumbs up and down on replies feeding the online feedback task (T9.4) | feedback is stored | Not started. Blocked: needs the feedback task (T9.4). |

### U-E. Plans (W4-W6, aligned with M8c)

| ID | Task | Done when | Status |
| --- | --- | --- | --- |
| U32 | My plans page: plan\_number, destination, dates, total, status badge (draft, booked, cancelled), filters | list matches the API | **Done.** List with plan number, resort, dates, total, status badge and status filters. The filter runs in the browser; the API also accepts `?status=`. |
| U33 | Plan detail: itemised cost, snow conditions then versus now, stale price label, actions that depend on status | actions correct for each status | **Partial.** Itemised card, stale-price label, cancel for drafts. Snow conditions then versus now is not built. |
| U34 | Fork and re-price: creates a new draft from an old plan and shows the price difference | the original is unchanged | **Partial.** Backend and UI fork a plan into a new draft and leave the original unchanged. Re-pricing and the price difference are not built. |
| U35 | Compare two plans | differences highlighted | **Done.** Select two or three plans on the plans page, then Compare; a table highlights the rows that differ. Uses `GET /api/plans/compare`. |
| U36 | Copy summary and download a calendar entry (.ics) | the .ics opens in a calendar app | **Done.** Copy summary and .ics download. Not yet opened in a real calendar app. |

### U-F. Booking UI (R2, after backend sandbox rehearsal)

| ID | Task | Done when | Status |
| --- | --- | --- | --- |
| U37 | Route /book/:planId, separate from chat: itemised flight, hotel and total, price-lock countdown, and the live snow re-check with a warning if the resort now fails the gate | an expired lock forces a re-price before booking | Not started. R2, gated on T4.12. |
| U38 | Stripe Payment Element, saved method display, 3D Secure on screen; card data never touches the app | test cards for success, decline and 3DS | Not started. R2. |
| U39 | Book Now button showing the total; one click disables it and sends an idempotency key with an explicit confirmation flag | a double click creates one booking | Not started. R2. |
| U40 | Status page: poll or stream status, survive a reload through the URL, map every status (section 6) | reloading mid-booking resumes | Not started. R2. |
| U41 | Assisted plans: show deep links and a form to record the external reference instead of a Book button | both plan types render | Not started. R2. |
| U42 | Booking history and receipt with references, cancellation and refund instructions | history lists bookings | Not started. R2. |
| U43 | Failure copy reviewed: say clearly whether anything was charged and what to do next | each failure state has reviewed text | Not started. R2. |

### U-G. Release hardening (W6-W9)

| ID | Task | Done when | Status |
| --- | --- | --- | --- |
| U44 | Accessibility: WCAG 2.2 AA pass, keyboard-only completion of the main flows, visible focus, reduced motion, axe-core in Playwright CI, one manual screen reader check | zero serious axe violations | **Partial.** axe-core (WCAG 2.2 AA tags) finds zero serious or critical violations on login, dashboard (card, drawer and chat open), plans, plan comparison, resort detail, resort comparison, onboarding, settings and the open chat sheet; keyboard-only sign in, card expand and chat send pass; visible focus ring on everything reached by Tab; focus trap and return tested on the sheet. No manual screen reader check, no reduced-motion handling. |
| U45 | Performance: route-level code splitting, Stripe and chat loaded lazily, lazy images, a bundle budget in CI, Lighthouse mobile runs | targets in section 7 | **Partial.** Chat, plans, settings, onboarding and resort pages are lazy-loaded; initial JavaScript is about 116 KB gzipped against a 200 KB budget enforced by `npm run check:bundle` (in CI and the image build); webcam images load lazily. zod, react-router and the dialog library account for most of the growth. No Lighthouse runs yet; Stripe does not exist yet. |
| U46 | Security: CSP allowing self and Stripe, no inline scripts, security headers set at the proxy, dependency audit, cookie flags verified | a full run shows no CSP violations | **Partial.** CSP (self plus Stripe), `nosniff`, referrer, permissions and HSTS headers set at the proxy, with violation reports logged by `/api/csp-report`; a Playwright run against the built container shows no violations, and a deliberate inline script is blocked. Dependency audit is clean after upgrading react-router to v7. Cookie flags are verified by tests. Not yet run behind real TLS. |
| U47 | Observability: frontend error tracking with source maps and release tags, web vitals, request ID propagation to backend logs | a staging error appears with a readable stack trace | Not started. |
| U48 | Tests: component tests for every state above, MSW integration tests, Playwright end to end (login, dashboard, chat, plan, sandbox booking) on Chromium and WebKit, visual snapshots for cards | green in CI on both browsers | **Partial.** Component, reducer and contract tests plus Playwright on Chromium and WebKit (38 end-to-end tests: login, session expiry, dashboard, chat, reconnect, plans, onboarding, settings, resort pages, mobile sheet, accessibility), and the same suite passes against the built Caddy container with the production CSP. Not done: MSW integration tests, visual snapshots for cards, a sandbox booking test (no booking UI yet). |
| U49 | Real device pass: iPhone Safari, Android Chrome, slow 4G profile, 360 px viewport | checklist signed off | Not started. |
| U50 | Release process: version stamp in the build, staging environment, smoke test script, rollback by redeploying the previous dist | one staged release and one rollback rehearsed | **Partial.** A no-mock smoke test (`e2e/smoke.spec.ts`, run with `E2E_BASE_URL` and `E2E_PASSWORD`) passed against the rebuilt compose stack: real login, onboarding, dashboard data, plans, settings and a real chat answer. Not done: version stamp in the build, a staging environment, rollback rehearsal. |

### U-H. Polish (after R1)

Dark mode with system default and a toggle (U51); installable PWA with an offline shell (U52); map view of resorts (U53); print-friendly plan (U54). Status: none started.

## 5. Backend changes the UI depends on

| Need | Detail | Status |
| --- | --- | --- |
| Auth | login, logout and me endpoints with a cookie session and CSRF token | **Done.** `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`; cookie session and CSRF token. |
| Dashboard | target\_weekend parameter, run\_kind, confidence and watch fields, excluded resorts with reasons, run progress (resorts checked of total) | **Partial.** Excluded resorts with reasons, forecast days, run summary counts, a live `resorts_checked` during a run, and a resort detail endpoint are done. Not done: target\_weekend, run\_kind, and confidence and watch fields. |
| Plans | list, get, fork and compare endpoints; plan\_number and status | **Done** except re-pricing. List with status filter, get, fork, compare, plan\_number and forked\_from\_id (migration 0008). |
| Config | an endpoint exposing feature flags, including booking enabled | **Done.** `GET /api/config` returns `features.booking_enabled` and `telegram_bot_username`. |
| Booking | a summary endpoint with price-lock expiry; the confirm and status endpoints. Your UI plan names book and status; the spec names summary, confirm and status, so reconcile the names | Not started. The booking service has summary, confirm and status; the names still need reconciling with the UI plan. |
| Chat events | event ids so a reconnect can resume, plus source and age metadata on every tool result | **Partial.** Source and age metadata on tool results and a history endpoint done. Event IDs not done (no replay). |
| Schema | expose the OpenAPI schema for type generation | **Done.** `/openapi.json` works again (it had been failing because of a missing import), response models are declared for the browser routes, and a committed snapshot is checked in tests. |

## 6. Booking status map

| Backend status | What the user sees | Action |
| --- | --- | --- |
| draft | itemised summary and countdown | Book Now |
| lock expired | prices changed or expired | re-price, then confirm again |
| pending | starting the booking | wait |
| flight\_held | flight reserved, nothing charged yet | wait |
| hotel\_held | flight and hotel reserved, nothing charged yet | wait |
| payment\_authorised | payment authorised, confirming | wait |
| confirmed or booked | done, with references | view receipt |
| failed | nothing booked; holds released; whether any charge was made | try again with a fresh confirmation |
| failed\_manual\_review | a problem partway; exactly what is held or charged and what to do | follow the instructions; an alert has been sent |
| cancelled | plan cancelled | back to plans |

## 7. Release criteria

**R1 (read-only):**

- [x] Cookie login works; nothing sensitive in localStorage
- [ ] Dashboard handles this and next weekend, every empty and error state, and shows why resorts were excluded
- [x] Chat reconnects and resumes, renders sanitised markdown, and shows source and age on every current fact (reconnect resumes the session; an unfinished reply is retried rather than replayed)
- [x] Plan history opens old plans and forks them (fork copies stored prices; no re-pricing)
- [ ] Lighthouse mobile at least 90 for performance, accessibility and best practices (starting targets)
- [x] Initial JavaScript under 200 KB gzipped (starting target): about 116 KB, enforced in CI
- [x] Zero serious axe violations; the main flows work by keyboard only (automated; manual screen reader pass still to do)
- [x] Playwright green on Chromium and WebKit; works at 360 px (desktop browser engines, not real devices)
- [ ] CSP report clean; frontend error tracking live with source maps

**R2 (booking):**

- [ ] Backend sandbox rehearsal complete (T4.12) and red-team suite clean (T9.14)
- [ ] Double submit, reload mid-booking and expired lock tested end to end
- [ ] Every status in section 6 has reviewed copy
- [ ] Assisted plan flow works
- [ ] One real low-value booking completed (T4.13)

## 8. Decisions

| ID | Decision | Recommendation | Status |
| --- | --- | --- | --- |
| UI-D1 | Cookie session or keep a bearer token | cookie session | Decided and built: cookie session. |
| UI-D2 | Allow a headless accessibility library (Radix or React Aria) for dialog, sheet, tabs and toast, despite the no component library rule | allow it; it brings no styling and avoids hand-built focus traps | Decided and built: Radix Dialog for the mobile chat sheet. |
| UI-D3 | Booking UI for bookable versus assisted plans | build both; depends on action plan decisions D1 and D2 | Open. |
| UI-D4 | Chart approach | inline SVG, no chart library | Decided and built: inline SVG sparkline. |
| UI-D5 | Proxy | Caddy for automatic TLS, or nginx if you prefer | Decided and built: Caddy. |

## 9. Order and risks

Suggested order: U-A first (W1-W2), then U-B and U-C, with U-D and U-E alongside once the backend M8 endpoints exist, then U-G. R1 is realistic around W8 to W9; the original one and two day estimates were optimistic. R2 follows the backend booking work.

| Risk | Mitigation |
| --- | --- |
| UI built ahead of backend endpoints that change | generate types from OpenAPI so drift fails CI (U3) |
| Chat renders hostile text | sanitiser plus a CSP (U24, U46) |
| Booking UI shipped before the backend is proven | R2 gated on T4.12 and T9.14; UI consumption of the feature flag remains to do (U7) |
| Mobile socket drops lose a conversation | resume by session id and retry an unfinished turn; event replay is not implemented (U23) |
| Accessibility fixed late | axe in CI from the start (U44) |
