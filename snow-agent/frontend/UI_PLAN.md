# UI Plan — Snow Intelligence Agent

## What already exists

The frontend is a working React 18 + TypeScript + Tailwind app (Vite, TanStack Query, Zustand). It builds clean and all 11 unit tests pass. The core scaffolding is in place:

| File | Status | Notes |
|---|---|---|
| `LoginGate.tsx` | ✅ Done | Token-based login, persisted to localStorage |
| `Dashboard.tsx` | ✅ Done | Responsive grid, desktop sidebar, mobile chat toggle |
| `PreferencesBar.tsx` | ✅ Done | Mode toggle, home city, departure airports, budget |
| `ResortCard.tsx` | ✅ Done | Score breakdown bars, webcam thumb, qualitative summary |
| `ChatPanel.tsx` | ✅ Done | WebSocket streaming, tool status, reconnect |
| `PlanCard.tsx` | ✅ Done | Itemised costs, cancel button, "no booking" notice |
| `StatusBanners.tsx` | ✅ Done | Stale data, partial failure, failed run alerts |
| `useChat.ts` | ✅ Done | WS lifecycle, session create/end, auth frame |
| `api/hooks.ts` | ✅ Done | All query/mutation hooks wired to backend |
| `api/types.ts` | ✅ Done | Full TypeScript types for all API shapes |

---

## What is missing / not production-ready

### P0 — Blockers (app won't work well without these)

**1. No loading skeletons**
Resort cards, chat panel, and preferences bar all show nothing while loading. Users see blank space with small grey text. Need skeleton placeholder cards matching the ResortCard dimensions.

**2. No token management UI**
`LoginGate` accepts any string as a token — there's no way for a user to know what token to enter, no way to get one from the UI, and no "wrong token" error message shown. Need either a proper auth flow or at minimum a clear instruction and error state.

**3. WebSocket reconnect is manual**
When the WS drops, the user sees "Chat connection closed" with a small "Reconnect" link. It should auto-reconnect with exponential backoff (3 attempts, then show the button).

**4. No mobile layout for ResortCard grid**
On phone widths the 3-column card grid collapses to 1 column but each card is very tall. The webcam thumb, score bars, and stats need a compact mobile variant.

**5. Frontend dev server not wired into Docker Compose**
Running `docker compose up` starts the backend but not the frontend. Users have to run `npm run dev` separately. The `dist/` folder exists from `npm run build` but there's no static file serving configured in the app service.

---

### P1 — Important gaps

**6. No booking flow in the UI**
The booking service runs at port 8001 and has a full API, but the frontend has no booking screen. After a user creates a plan via chat, they can see it in `PlanCard` but cannot proceed to book. Need a "Book this trip" flow: show itemised consent breakdown → "Confirm & Book" button → polling for booking status.

**7. No webcam image error state**
`WebcamThumb` fetches images via authenticated `apiFetch`, but if the image 404s or the blob URL fails there's no fallback that tells the user why (the camera is offline vs the image simply hasn't been captured yet for this run).

**8. No run progress indicator**
When a user clicks "Refresh data", a run is started but there's no live progress — the query just re-polls every 30s. Should show a live spinner/progress bar while `run.status === "running"`.

**9. No settings / account page**
Users cannot set their email or Telegram chat ID from the UI (both are in the `Prefs` type but not exposed in `PreferencesBar`). These are needed for delivery.

**10. No error boundaries**
A single component crash (e.g. a malformed API response) will blank the whole page. Need React `ErrorBoundary` wrappers around at least the ResortCard grid and ChatPanel.

---

### P2 — Polish / nice-to-have

**11. Dark mode** — Tailwind dark mode classes not applied anywhere.

**12. Resort detail view** — clicking a ResortCard shows only what's on the card. A detail panel/modal could show the full 5-day forecast chart, historical reliability trend, and all webcam metadata.

**13. Forecast visualisation** — `forecast_detail` JSON is fetched but never rendered. A small inline bar/chart showing the 5-day temp + snowfall would be compelling.

**14. Plan history** — only the latest draft plan is shown. A "My plans" section listing all plans with status badges (draft / booked / cancelled) would complete the user journey.

**15. Accessibility pass** — the existing markup uses `role` and `aria-label` correctly in most places, but focus management when the chat panel opens/closes on mobile and colour contrast on the sky-700 score bars need checking.

---

## Recommended build order

### Phase A — Make it runnable end-to-end (P0 items, ~1 day)

1. Serve the built frontend from the app container (configure Vite proxy in dev, serve `dist/` in prod via FastAPI `StaticFiles`)
2. Add skeleton loaders for `ResortCard`, `Dashboard`, `ChatPanel`
3. Add auto-reconnect with backoff to `useChat`
4. Add error boundaries around the card grid and chat panel
5. Fix `LoginGate` to show a "Invalid token" state on 401

### Phase B — Complete the user journey (P1 items, ~2 days)

6. Booking flow: `PlanCard` "Book this trip" button → consent screen (itemised breakdown) → confirm → polling for `status === "booked"` or error
7. Run progress: poll `GET /api/dashboard/weekly` every 5s while a run is in progress, show animated progress bar
8. Email + Telegram fields in preferences
9. Webcam offline vs not-yet-captured distinction

### Phase C — Polish (P2 items, ongoing)

10. Resort detail modal with 5-day forecast chart
11. Plan history list
12. Dark mode
13. Accessibility audit

---

## Tech decisions already locked in (don't change)

- **Vite + React 18 + TypeScript** — build toolchain
- **TanStack Query** — all server state; `staleTime: 30_000` for dashboard data
- **Zustand** — UI state only (token, chatOpen); persisted to localStorage
- **Tailwind CSS 3** — styling; no component library added
- **Vitest + Testing Library** — unit tests
- **Playwright** — e2e tests (spec file exists in `frontend/e2e/`)
- **WebSocket** (`/api/chat/session/{id}/messages`) — streaming chat; auth via first frame

---

## API surface the UI depends on

| Endpoint | Used by |
|---|---|
| `GET /api/user/prefs` | PreferencesBar |
| `PATCH /api/user/prefs` | PreferencesBar (mode, city, airports, budget) |
| `GET /api/user/cities` | PreferencesBar city dropdown |
| `GET /api/dashboard/weekly` | Dashboard resort grid |
| `POST /api/dashboard/refresh` | "Refresh data" button |
| `GET /api/plans` | PlanCard (latest draft) |
| `DELETE /api/plans/{id}` | PlanCard cancel |
| `POST /api/chat/session` | useChat connect |
| `WS /api/chat/session/{id}/messages` | useChat streaming |
| `POST /api/chat/session/{id}/end` | useChat disconnect |
| `GET /api/webcam/{id}/image` | WebcamThumb |
| *(booking)* `POST :8001/booking/plans/{id}/book` | Phase B booking flow |
| *(booking)* `GET :8001/booking/plans/{id}/status` | Phase B polling |

