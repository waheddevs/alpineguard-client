You are the senior frontend engineer building the Alpine Guard MVP, an
operator dashboard for reviewing ski-slope incidents. Implement the project
end to end in the current repository. Use the three attached design
references for Resort Overview, Live Monitoring, and Incident Center.

Inspect the repository, AGENTS.md, package manager, and existing components
first. Preserve compatible conventions. If the repo is empty, scaffold a
Next.js App Router app with TypeScript strict mode, Tailwind CSS, shadcn/ui
primitives where useful, Lucide icons, TanStack Query, and Zod. Use Vitest
and Playwright for the tests specified below.

PRODUCT SCOPE

Build three functional routes:

- /overview
- /monitoring?cameraId=...
- /incidents?incidentId=...

Redirect / to /overview. Preserve camera selection, incident selection,
filters, and page number in the URL where applicable. Show only working
navigation. Cross-link overview alerts and monitoring detections to the
corresponding incident. Support direct links and browser back/forward.

Organize code by feature. Use src/app for routes, src/features/overview,
src/features/monitoring, src/features/incidents, shared reusable UI under
src/components, and a typed HTTP client and DTO schemas under src/lib/api.
Follow existing equivalent folders if the project already has them.

DESIGN

Use the supplied references for desktop composition, visual hierarchy, and
spacing. Use dark navy surfaces, mint for active and normal states, coral
for high-priority incidents, and amber for warnings. Use text and icons
alongside status colors. Use Inter and tabular numerals for operational
metrics and timestamps.

At desktop widths, use a persistent sidebar and the reference layouts.
At narrower widths, collapse navigation and stack the incident detail or
detection panel below the primary content. Keep tables scrollable within
their container and avoid viewport-wide horizontal overflow. Provide
keyboard access, focus states, accessible icon labels, reduced motion,
and a live region announcing new incidents without stealing focus.

Build the dashboard from UI components. Render the actual configured video
or a truthful unavailable state. If the references are missing, follow the
written layouts and continue implementation.

RESORT OVERVIEW

Show four cards using backend values:

- Active cameras: online / total.
- Skiers on slopes: current camera-scoped track count, shown as an estimate.
- Active incidents: open + in-progress incidents.
- Average response time: time from detection to first acknowledgment.
  Show an em dash when no acknowledgment exists.

Show a large selected-camera preview, camera thumbnails, and a priority
alerts panel. Clicking a camera changes the preview. Clicking an alert opens
the selected incident. Derive connection and health labels from actual
responses. Use a visible Demo Feed or Recorded Analysis label as appropriate.

LIVE MONITORING

Use HTMLVideoElement with an SVG or canvas overlay. Draw normalized
bounding boxes, pose keypoints and skeleton edges, camera-session track IDs,
and fall emphasis. Hide low-confidence points and their edges.

Use video.currentTime as the time source. Fetch and cache pose frames in
bounded time windows scoped by sessionId. Select the closest frame within
250 ms of the displayed video time. Hide stale or unavailable overlays.
Account for object-fit: contain, letterboxing, resize, and fullscreen.
Use requestVideoFrameCallback where available, with a fallback. Cancel
obsolete fetches and clear old overlay state when changing cameras or seeking.
Keep per-frame drawing out of full-page React state.

Provide play/pause, seek, speed, mute where audio exists, fullscreen, and
pose overlay toggle. Display actual video dimensions after metadata loads.
Show FPS only when available, distinguishing source FPS from analysis FPS.
Handle autoplay restrictions with an explicit play button.

The AI Detection panel shows the incident matching the current camera,
session, and playback time. Show location, track ID, posture, score when
available, severity, and timeline. Use a waiting state when there is no
matching detection. Show a working Review Incident action.

INCIDENT CENTER

Show open, in-progress, and resolved counts, a filterable incident table,
and a selected-incident detail panel. Include status, severity, type,
camera, and date range filters. Clearly label the scope of counts. Use
the incident detail API response and keep selection stable across refreshes.

Show a snapshot when provided, camera and zone, severity, elapsed time,
detection score when available, and the event timeline.

Transitions:
- OPEN -> IN_PROGRESS via ACKNOWLEDGE.
- An IN_PROGRESS incident can receive DISPATCH_PATROL once in demo mode.
- IN_PROGRESS -> RESOLVED via RESOLVE.

Label dispatch as “Simulate patrol dispatch” and confirm it in a dialog.
Do not imply that a message was sent to a real patrol. Disable unavailable
actions and show the reason. On a 409, refresh the incident and show its
current state. Reuse the same Idempotency-Key when retrying the same
user action. Use the CSV endpoint with the current filters.

API CONTRACT

Base URL: /api/v1. Configure a same-origin proxy for development and
deployment. Use credentialed requests and forward cookies. Keep NEXT_PUBLIC
variables free of secrets.

GET /cameras -> { items: Camera[] }
GET /summary -> {
  onlineCameras, totalCameras, activeTracks, activeIncidents,
  avgResponseSeconds, counts: { open, inProgress, resolved }
}
GET /sessions/{sessionId}/pose?fromMs=0&toMs=10000 -> { frames: PoseFrame[] }
GET /incidents?status=&severity=&type=&cameraId=&from=&to=&page=1&pageSize=20
  -> { items: Incident[], total, page, pageSize }
GET /incidents/export -> CSV, same filters without pagination
GET /incidents/{id} -> Incident & { events: IncidentEvent[] }
POST /incidents/{id}/actions
  Header: Idempotency-Key: UUID
  Body: { action: "ACKNOWLEDGE" | "DISPATCH_PATROL" | "RESOLVE",
          note?: string }
  Response: Incident & { events: IncidentEvent[] }
GET /events -> SSE event "incident.changed" with JSON { incidentId }

POST /auth/login with { username, password } -> { user }
GET /auth/me -> { user }
POST /auth/logout -> 204
User: { id, displayName, role: "OPERATOR" | "VIEWER" }

Camera: {
  id, name, zone, status: "ONLINE" | "OFFLINE",
  sessionId: string | null, videoUrl: string | null,
  posterUrl: string | null, sourceMode: "DEMO" | "ANALYSIS",
  sourceFps: number | null, analysisFps: number | null
}
PoseFrame: { tMs, tracks: [{ trackId, bbox: [x,y,w,h],
  keypoints: [{ name,x,y,score }], posture: "UPRIGHT" | "FALLEN" | "UNKNOWN" }] }
Incident: {
  id, cameraId, sessionId, cameraName, zone, trackId,
  type: "FALL" | "PROLONGED_INACTIVITY",
  severity: "HIGH" | "MEDIUM",
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED",
  confidence: number | null, sourceMode: "DEMO" | "ANALYSIS",
  detectedAt, videoTimeMs, acknowledgedAt: string | null,
  resolvedAt: string | null, snapshotUrl: string | null
}
IncidentEvent: { id, type: "DETECTED" | "ACKNOWLEDGED" |
  "PATROL_SIMULATED" | "RESOLVED", at, actorName: string | null,
  note: string | null }

All wall-clock timestamps are UTC ISO 8601. tMs and videoTimeMs are integer
milliseconds relative to the session video start. Coordinates are normalized
0..1 in source-video space. IDs are strings. API errors use
{ error: { code, message } }. Date filters use from inclusive, to exclusive.

Authenticated viewers can read the dashboard. Only operators can mutate
incidents. Handle 401 by redirecting to login with a safe internal return
path. Use SSE to invalidate persisted incident data and refetch on reconnect.
If SSE is disconnected, fall back to polling with backoff. Backend state is
authoritative. Enabling mock mode must be explicit, with a visible label;
do not silently substitute fixtures for API errors.

IMPLEMENTATION ORDER

1. Set up routes, layout, design tokens, DTO schemas, and API transport.
2. Build a deterministic mock transport so UI can be tested independently.
3. Implement login, overview, monitoring, and incident actions.
4. Integrate the real backend, SSE, and error states.
5. Write setup instructions and run typecheck, lint, tests, and build.

ACCEPTANCE TESTS

- Operator signs in, changes camera, seeks video, and sees the correctly
  aligned overlay after seeking, resizing, and entering fullscreen.
- An overview alert opens the corresponding incident via a direct link.
- Operator acknowledges, simulates patrol dispatch, and resolves; the
  timeline and summary update, including after reload.
- Viewer can inspect incidents and cannot invoke operator actions.
- Filtered CSV export uses the active filter values.
- Reconnect, offline camera, empty results, unavailable media, expired
  session, and conflicting updates produce meaningful UI states.
- Verify desktop and narrow layouts against the reference screens.

Deliver working source, .env.example, and README. Document how to run mock
and integrated modes and the results of the checks you actually ran.
Report missing media or integration dependencies accurately.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
