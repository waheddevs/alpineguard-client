import type {
  Action,
  Camera,
  IncidentDetail,
  PoseFrame,
  User,
} from "./schemas";
import { ApiError } from "./errors";

export const MOCK_STORAGE_KEY = "alpine-guard-demo-v1";
const baseTime = "2026-12-01T08:00:00.000Z";
export function seedIncidents(): IncidentDetail[] {
  return Array.from({ length: 9 }, (_, n) => {
    const camera = (n % 3) + 1;
    const detectedAt = new Date(
      Date.parse(baseTime) - n * 180000,
    ).toISOString();
    const status = n < 3 ? "OPEN" : n < 5 ? "IN_PROGRESS" : "RESOLVED";
    const acknowledgedAt =
      n >= 3
        ? new Date(Date.parse(detectedAt) + 42000 + n * 1000).toISOString()
        : null;
    const resolvedAt =
      n >= 5 ? new Date(Date.parse(detectedAt) + 120000).toISOString() : null;
    return {
      id: `INC-${1042 - n}`,
      cameraId: `cam-${camera}`,
      sessionId: `session-${camera}`,
      cameraName: ["Summit Ridge", "Alpine Run", "North Bowl"][camera - 1],
      zone: ["Upper mountain", "Central slopes", "North sector"][camera - 1],
      trackId: String(24 + n),
      type: n % 3 === 1 ? "PROLONGED_INACTIVITY" : "FALL",
      severity: n % 3 === 1 ? "MEDIUM" : "HIGH",
      status,
      confidence: n === 2 ? null : 0.96 - n * 0.02,
      sourceMode: "DEMO",
      detectedAt,
      videoTimeMs: 5000 + n * 1000,
      acknowledgedAt,
      resolvedAt,
      snapshotUrl: null,
      events: [
        {
          id: `event-${n}-1`,
          type: "DETECTED",
          at: detectedAt,
          actorName: null,
          note: null,
        },
        ...(acknowledgedAt
          ? [
              {
                id: `event-${n}-2`,
                type: "ACKNOWLEDGED" as const,
                at: acknowledgedAt,
                actorName: "Demo operator",
                note: null,
              },
            ]
          : []),
        ...(resolvedAt
          ? [
              {
                id: `event-${n}-3`,
                type: "RESOLVED" as const,
                at: resolvedAt,
                actorName: "Demo operator",
                note: null,
              },
            ]
          : []),
      ],
    };
  });
}
export function demoCameras(): Camera[] {
  return ["Summit Ridge", "Alpine Run", "North Bowl", "Valley Base"].map(
    (name, i) => ({
      id: `cam-${i + 1}`,
      name,
      zone: ["Upper mountain", "Central slopes", "North sector", "Base area"][
        i
      ],
      status: i === 3 ? "OFFLINE" : "ONLINE",
      sessionId: i === 3 ? null : `session-${i + 1}`,
      videoUrl: i === 3 ? null : process.env.NEXT_PUBLIC_DEMO_VIDEO_URL || null,
      posterUrl: process.env.NEXT_PUBLIC_DEMO_POSTER_URL || null,
      sourceMode: "DEMO",
      sourceFps: null,
      analysisFps: i === 3 ? null : 10,
    }),
  );
}
type MockState = {
  incidents: IncidentDetail[];
  user: User | null;
  completed: Record<string, { fingerprint: string; result: IncidentDetail }>;
};
export class MockBackend {
  private memory: MockState = {
    incidents: seedIncidents(),
    user: null,
    completed: {},
  };
  constructor(
    private storage?: Pick<Storage, "getItem" | "setItem">,
    private onChange?: (id: string) => void,
  ) {}
  private read(): MockState {
    const raw = this.storage?.getItem(MOCK_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as MockState) : this.memory;
  }
  private save(state: MockState) {
    this.memory = state;
    this.storage?.setItem(MOCK_STORAGE_KEY, JSON.stringify(state));
  }
  async request(path: string, init: RequestInit = {}): Promise<unknown> {
    if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const url = new URL(path, "http://mock.local");
    const state = this.read();
    if (url.pathname === "/auth/login") {
      const { username, password } = JSON.parse(String(init.body)) as {
        username: string;
        password: string;
      };
      if (!["operator", "viewer"].includes(username) || password !== "demo")
        throw new ApiError(
          401,
          "Use operator or viewer with password demo.",
          "INVALID_CREDENTIALS",
        );
      state.user = {
        id: username,
        displayName: username === "operator" ? "Alex Morgan" : "Jamie Lee",
        role: username === "operator" ? "OPERATOR" : "VIEWER",
      };
      this.save(state);
      return { user: state.user };
    }
    if (!state.user)
      throw new ApiError(
        401,
        "Your session has expired. Please sign in.",
        "UNAUTHENTICATED",
      );
    if (url.pathname === "/auth/me") return { user: state.user };
    if (url.pathname === "/auth/logout") {
      state.user = null;
      this.save(state);
      return undefined;
    }
    if (url.pathname === "/cameras") return { items: demoCameras() };
    if (url.pathname === "/summary") {
      const counts = { open: 0, inProgress: 0, resolved: 0 };
      const responses: number[] = [];
      state.incidents.forEach((i) => {
        counts[
          i.status === "OPEN"
            ? "open"
            : i.status === "IN_PROGRESS"
              ? "inProgress"
              : "resolved"
        ]++;
        if (i.acknowledgedAt)
          responses.push(
            (Date.parse(i.acknowledgedAt) - Date.parse(i.detectedAt)) / 1000,
          );
      });
      return {
        onlineCameras: 3,
        totalCameras: 4,
        activeTracks: 18,
        activeIncidents: counts.open + counts.inProgress,
        avgResponseSeconds: responses.length
          ? responses.reduce((a, b) => a + b, 0) / responses.length
          : null,
        counts,
      };
    }
    if (/^\/sessions\/[^/]+\/pose$/.test(url.pathname)) {
      const from = Number(url.searchParams.get("fromMs") || 0),
        to = Number(url.searchParams.get("toMs") || 10000);
      if (to - from > 11000 || from < 0 || to < from)
        throw new ApiError(400, "Pose window must be bounded.");
      return { frames: makePoseFrames(from, to) };
    }
    if (url.pathname === "/incidents" || url.pathname === "/incidents/export") {
      const items = state.incidents.filter(
        (i) =>
          ["status", "severity", "type", "cameraId"].every(
            (k) =>
              !url.searchParams.get(k) ||
              i[k as keyof IncidentDetail] === url.searchParams.get(k),
          ) &&
          (!url.searchParams.get("from") ||
            i.detectedAt >= url.searchParams.get("from")!) &&
          (!url.searchParams.get("to") ||
            i.detectedAt < url.searchParams.get("to")!),
      );
      if (url.pathname.endsWith("/export")) {
        const keys = [
          "id",
          "status",
          "severity",
          "type",
          "cameraName",
          "detectedAt",
        ] as const;
        return [
          keys.join(","),
          ...items.map((i) => keys.map((k) => csvCell(i[k])).join(",")),
        ].join("\r\n");
      }
      const page = Math.max(1, Number(url.searchParams.get("page") || 1)),
        pageSize = Math.min(
          100,
          Math.max(1, Number(url.searchParams.get("pageSize") || 20)),
        );
      return {
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total: items.length,
        page,
        pageSize,
      };
    }
    const match = url.pathname.match(/^\/incidents\/([^/]+)(\/actions)?$/);
    if (match) {
      const incident = state.incidents.find(
        (i) => i.id === decodeURIComponent(match[1]),
      );
      if (!incident)
        throw new ApiError(
          404,
          "This incident could not be found.",
          "NOT_FOUND",
        );
      if (!match[2]) return incident;
      if (state.user.role !== "OPERATOR")
        throw new ApiError(
          403,
          "Only operators can change incidents.",
          "FORBIDDEN",
        );
      const key = new Headers(init.headers).get("Idempotency-Key");
      if (!key) throw new ApiError(400, "An idempotency key is required.");
      const fingerprint = `${incident.id}:${String(init.body)}`;
      if (state.completed[key]) {
        if (state.completed[key].fingerprint !== fingerprint)
          throw new ApiError(409, "Key already used for another action.");
        return state.completed[key].result;
      }
      const { action, note } = JSON.parse(String(init.body)) as {
        action: Action;
        note?: string;
      };
      applyAction(incident, action, state.user.displayName, note);
      state.completed[key] = { fingerprint, result: structuredClone(incident) };
      this.save(state);
      this.onChange?.(incident.id);
      return incident;
    }
    throw new ApiError(404, "Mock endpoint not found.");
  }
}
export function applyAction(
  incident: IncidentDetail,
  action: Action,
  actorName: string,
  note?: string,
) {
  const now = new Date().toISOString();
  const allowed =
    action === "ACKNOWLEDGE"
      ? incident.status === "OPEN"
      : action === "RESOLVE"
        ? incident.status === "IN_PROGRESS"
        : action === "DISPATCH_PATROL" &&
          incident.status === "IN_PROGRESS" &&
          incident.sourceMode === "DEMO" &&
          !incident.events.some((e) => e.type === "PATROL_SIMULATED");
  if (!allowed)
    throw new ApiError(
      409,
      "The incident has changed. Its current state has been refreshed.",
      "CONFLICT",
    );
  if (action === "ACKNOWLEDGE") {
    incident.status = "IN_PROGRESS";
    incident.acknowledgedAt = now;
  }
  if (action === "RESOLVE") {
    incident.status = "RESOLVED";
    incident.resolvedAt = now;
  }
  incident.events.push({
    id: crypto.randomUUID(),
    type:
      action === "ACKNOWLEDGE"
        ? "ACKNOWLEDGED"
        : action === "RESOLVE"
          ? "RESOLVED"
          : "PATROL_SIMULATED",
    at: now,
    actorName,
    note: note || null,
  });
}
function csvCell(value: string) {
  return `"${(/^[=+@-]/.test(value) ? "'" : "") + value.replaceAll('"', '""')}"`;
}
export function makePoseFrames(from: number, to: number): PoseFrame[] {
  return Array.from(
    { length: Math.max(0, Math.ceil((to - from) / 100)) },
    (_, n) => {
      const tMs = Math.ceil(from / 100) * 100 + n * 100;
      const x = 0.2 + (tMs % 30000) / 100000;
      const fallen = tMs >= 5000 && tMs <= 15000;
      const points = [
        ["nose", 0.05, 0.02],
        ["left_shoulder", 0.03, 0.06],
        ["right_shoulder", 0.07, 0.06],
        ["left_elbow", 0.01, 0.1],
        ["right_elbow", 0.09, 0.1],
        ["left_wrist", 0, 0.14],
        ["right_wrist", 0.1, 0.14],
        ["left_hip", 0.035, 0.13],
        ["right_hip", 0.065, 0.13],
        ["left_knee", 0.025, 0.19],
        ["right_knee", 0.075, 0.19],
        ["left_ankle", 0.015, 0.25],
        ["right_ankle", 0.085, 0.25],
      ] as const;
      return {
        tMs,
        tracks: [
          {
            trackId: "24",
            bbox: [x, 0.35, fallen ? 0.27 : 0.12, fallen ? 0.12 : 0.28],
            posture: fallen ? "FALLEN" : "UPRIGHT",
            keypoints: points.map(([name, px, py]) => ({
              name,
              x: x + (fallen ? py : px),
              y: 0.35 + (fallen ? px : py),
              score: name === "right_wrist" ? 0.2 : 0.98,
            })),
          },
        ],
      };
    },
  );
}
