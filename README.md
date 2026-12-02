# Alpine Guard

A Next.js App Router dashboard for ski-slope incident review. Includes Resort Overview, Live Monitoring, Incident Center, and operator/viewer authentication. Built with strict TypeScript, Tailwind CSS 4, Inter, Lucide, TanStack Query, Zod, and Radix Dialog.

## Run locally

Use Node.js 20.9+ (Node 24 recommended) and npm. Dependencies are pinned in `package-lock.json`.

```sh
npm ci
npm run dev:mock
```

Open http://localhost:3000. In **explicit mock mode**, sign in with `operator` / `demo` or `viewer` / `demo`. The banner always identifies simulated data. No patrol messages are sent. On Windows with PowerShell execution restrictions, use `npm.cmd` and `npx.cmd`.

Mock incidents, actions, idempotency results, and the mock user persist in this browser's local storage under `alpine-guard-demo-v1`. Delete that key in browser developer tools to reset. The seed is deterministic, dated December 1, 2026 at 08:00 UTC. Mock authentication is only a UI development tool, not production access control. Do not deploy a production build with mock mode enabled.

## Connect a backend

Copy `.env.example` to `.env.local` and set:

```dotenv
NEXT_PUBLIC_MOCK_MODE=false
API_UPSTREAM_URL=http://localhost:8000
```

```sh
npm run dev
# Production, after configuring the environment:
npm run build
npm start
```

`NEXT_PUBLIC_*` values are public and inlined at build time; restart/rebuild when changing them. `API_UPSTREAM_URL` is server-only and points to the origin **without** `/api/v1`. Never put secrets in a public variable.

The App Router handler at `src/app/api/v1/[...path]/route.ts` proxies `/api/v1` to the upstream in development and deployment. It forwards cookies, idempotency keys, and SSE last-event IDs; streams response bodies; disables caching/buffering; and relays `Set-Cookie` headers with the upstream Domain removed for same-origin use. Cross-origin writes are rejected. Deploy with a Node.js Next.js runtime; static export is not supported. Configure any ingress/load balancer to allow long-lived SSE connections without buffering. The backend must enforce authentication, operator authorization, valid transitions, CSRF protection, and durable idempotency. HTTPS and secure cookies are required for production.

An absent/unreachable backend produces an explicit configuration/connection error. API failures never switch to mock data. A 401 redirects to login with an allowlisted internal return path. Logout clears the query cache.

## Media and analysis

**No design reference images, resort recordings, snapshots, credentials, or running backend were supplied.** The interface follows AGENTS.md's written composition. Normal mock mode deliberately shows media-unavailable states; it does not present a decorative image as a live feed.

To preview a recording in mock mode, put a licensed recording under `public/` and set:

```dotenv
NEXT_PUBLIC_DEMO_VIDEO_URL=/your-recording.mp4
NEXT_PUBLIC_DEMO_POSTER_URL=/your-optional-poster.jpg
```

Create `public/` if needed. The default mock pose sequence is synthetic calibration data; it is **not analysis of your recording**. Use integrated mode with real session pose frames to assess tracking quality. All mock cameras share the optional recording, but camera sessions remain distinct. Demo video FPS is unspecified; the UI does not invent source FPS. Analysis FPS in the mock fixture is 10.

Playback uses the actual HTML video clock, no autoplay, and an explicit play button. Controls include play/pause, seeking, speed, fullscreen, pose toggle, and audio mute when an audio track is detected. Dimensions come from loaded metadata. Audio-track detection depends on browser audio-track/decoder capabilities; a disabled control explains when audio is not detected.

The canvas is fitted to source video coordinates using `object-fit: contain` geometry and a ResizeObserver, including fullscreen letterboxing. Frames are drawn outside React state using `requestVideoFrameCallback`, with requestAnimationFrame fallback. Pose requests span 10-second windows plus a 250 ms overlap on each side, are scoped by session, and retain only nearby windows. Seeks/camera changes cancel obsolete requests and clear old overlays. The nearest frame is shown only within 250 ms, and keypoints/edges below 0.5 confidence are hidden. Transient pose errors retry. A detection panel shows the most recent matching camera/session incident for 5 seconds after its recording timestamp; this is a documented display window, not a claim about incident duration.

The summary's `activeTracks` is shown as an estimate of **camera-scoped tracks**, not distinct resort visitors. The API provides no camera-selection parameter for `/summary`, so this card displays the backend summary unchanged when preview selection changes. Counts are clearly resort-wide. Average response time comes from the backend and is blank when unavailable. All displayed event timestamps and date filters use UTC; `from` is inclusive and `to` is exclusive.

## Behavior

- `/` redirects to `/overview`; `/monitoring?cameraId=...` and `/incidents?incidentId=...` support direct links and history navigation.
- Camera selection, incident selection, table filters, and page number are URL state. The selected incident comes from its detail endpoint and remains selected during filter changes and refreshes.
- Only operators can acknowledge, simulate one demo dispatch, or resolve. Disabled actions explain why. The accessible confirmation dialog explicitly says no real patrol is contacted.
- Mutations reuse one UUID on automatic/manual retries of the same user action. A 409 refreshes current server state before further action. Timeline and counts reconcile after mutations.
- SSE `incident.changed` invalidates incident/detail/summary data. Opening/reopening SSE refetches current state. Disconnects fall back to polling at 2, 4, 8, 16, then 30-second intervals; reconnection stops polling. Mock changes use local browser events and storage events across tabs.
- CSV is downloaded from the export endpoint using the active filter values, without pagination or selection parameters.
- Keyboard focus, skip navigation, status text/icons, a polite change announcement, reduced motion, mobile navigation, and contained horizontal table scrolling are included.

## Source map

```text
src/app/                  Routes, same-origin proxy, global tokens/styles
src/features/overview/    Overview and camera selector
src/features/monitoring/  Video player, pose geometry/rendering, detection panel
src/features/incidents/   Filters, table, details, timeline, guarded actions
src/components/           App shell, query provider, reusable UI
src/lib/api/              DTO schemas, transport, mock backend, query/SSE hooks
tests/unit/               Contract, transitions, idempotency, filters, pose math
tests/e2e/                Browser workflows, media alignment, SSE/error scenarios
```

## Validation

```sh
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

Playwright starts isolated mock (3100) and integrated (3101) development servers. The integrated tests intercept HTTP responses and inject EventSource lifecycle events; they exercise real-mode client handling but do not certify a deployed backend. Media tests create a real local WebM recording of a labelled synthetic calibration surface, then check pose synchronization, resizing, fullscreen, camera changes, and both rendering callbacks. The fixture exists only in ignored `.qa/` and is not shipped as resort media. Other browser tests exercise unavailable recordings. Browser artifacts go to `test-results/` and `playwright-report/`.

For restricted environments, install Chromium under `.qa/browsers` and set `PLAYWRIGHT_BROWSERS_PATH` to that absolute directory for installation and tests. Do not run the production build concurrently with the development servers using the same `.next` directory.

Checks run on December 1, 2026, using Node 24.18.0, Next.js 16.4.6, and Playwright Chromium:

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed, no warnings |
| `npm test` | 25 tests passed across 4 files |
| `npm run test:e2e -- --repeat-each=2` | 22/22 passed: all 11 browser scenarios completed twice with retries disabled |
| Session-expiry regression | 5/5 consecutive runs passed after fixing the navigation wait |
| `npm run build` | Passed; all routes and the dynamic API proxy built successfully |
| Production smoke check | `/` redirected to `/overview`; dashboard/login routes returned 200; unconfigured API returned the expected 503 |
| Visual review | Reviewed desktop overview/monitoring/incident screenshots and narrow layouts at 390 px; no viewport-wide horizontal overflow |

The acceptance work caught and fixed rapid filter updates overwriting URL parameters, a positioned table label escaping its scroll container, and form submission before hydration. Real video seeking, letterboxing after resize/fullscreen, and the callback fallback were verified against the generated calibration recording.

The follow-up E2E run also corrected two timing-sensitive test assertions: session expiration now waits for navigation commit before asserting the login redirect, and resize/fullscreen checks wait for layout to settle while retaining the same geometry and 250 ms synchronization limits. ESLint and Git ignore generated `.next-*` output directories. The final HTML report is at `playwright-report/index.html` and the run status is at `test-results/.last-run.json`. A restricted Windows sandbox stalled during child-server cleanup; the completed 22-test run used a process context allowed to clean up its own child processes.

Actual resort integration and visual comparison to the absent reference images remain unverified because those dependencies were not provided.
