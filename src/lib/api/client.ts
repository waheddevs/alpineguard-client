import { z } from "zod";
import { ApiError } from "./errors";
import { MockBackend } from "./mock";
import {
  cameraListSchema,
  detailSchema,
  incidentListSchema,
  poseSchema,
  summarySchema,
  userSchema,
  type Action,
} from "./schemas";
export const MOCK_MODE = process.env.NEXT_PUBLIC_MOCK_MODE === "true";
let mock: MockBackend | undefined;
async function transport(
  path: string,
  init: RequestInit = {},
  csv = false,
): Promise<unknown> {
  try {
    if (MOCK_MODE) {
      mock ??= new MockBackend(window.localStorage, (incidentId) =>
        window.dispatchEvent(
          new CustomEvent("mock:incident.changed", { detail: { incidentId } }),
        ),
      );
      return await mock.request(path, init);
    }
    const response = await fetch(`/api/v1${path}`, {
      ...init,
      credentials: "include",
      cache: "no-store",
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new ApiError(
        response.status,
        body?.error?.message || `Request failed (${response.status}).`,
        body?.error?.code,
      );
    }
    return response.status === 204
      ? undefined
      : csv
        ? response.text()
        : response.json();
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 401 &&
      path !== "/auth/login" &&
      typeof window !== "undefined" &&
      window.location.pathname !== "/login"
    ) {
      window.location.replace(
        `/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`,
      );
    }
    throw error;
  }
}
async function get<T>(
  path: string,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  const result = schema.safeParse(await transport(path, { signal }));
  if (!result.success)
    throw new ApiError(
      502,
      "The service returned an invalid response.",
      "INVALID_RESPONSE",
    );
  return result.data;
}
export const api = {
  me: (signal?: AbortSignal) =>
    get("/auth/me", z.object({ user: userSchema }), signal),
  login: async (username: string, password: string) =>
    z.object({ user: userSchema }).parse(
      await transport("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      }),
    ),
  logout: () => transport("/auth/logout", { method: "POST" }),
  cameras: (signal?: AbortSignal) => get("/cameras", cameraListSchema, signal),
  summary: (signal?: AbortSignal) => get("/summary", summarySchema, signal),
  incidents: (params: URLSearchParams, signal?: AbortSignal) =>
    get(`/incidents?${params}`, incidentListSchema, signal),
  incident: (id: string, signal?: AbortSignal) =>
    get(`/incidents/${encodeURIComponent(id)}`, detailSchema, signal),
  pose: (
    sessionId: string,
    fromMs: number,
    toMs: number,
    signal?: AbortSignal,
  ) =>
    get(
      `/sessions/${encodeURIComponent(sessionId)}/pose?fromMs=${fromMs}&toMs=${toMs}`,
      poseSchema,
      signal,
    ),
  action: async (id: string, action: Action, key: string) =>
    detailSchema.parse(
      await transport(`/incidents/${encodeURIComponent(id)}/actions`, {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: JSON.stringify({ action }),
      }),
    ),
  export: async (params: URLSearchParams) =>
    String(await transport(`/incidents/export?${params}`, {}, true)),
};

// Follow pagination so overview priority and camera detections are not limited to page one.
export async function incidentFeed(
  filters: URLSearchParams,
  signal?: AbortSignal,
) {
  const items = new Map<
    string,
    z.infer<typeof incidentListSchema>["items"][number]
  >();
  let page = 1;
  while (true) {
    const params = new URLSearchParams(filters);
    params.set("page", String(page));
    params.set("pageSize", "100");
    const result = await api.incidents(params, signal);
    result.items.forEach((incident) => items.set(incident.id, incident));
    if (result.page * result.pageSize >= result.total || !result.items.length)
      break;
    if (result.page !== page)
      throw new ApiError(
        502,
        "The service returned an inconsistent incident page.",
      );
    page++;
  }
  return { items: [...items.values()] };
}
