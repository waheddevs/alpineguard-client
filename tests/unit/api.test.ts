import { describe, expect, it } from "vitest";
import { MockBackend, seedIncidents, applyAction } from "@/lib/api/mock";
import { incidentParams, safeReturnPath } from "@/lib/api/filters";
import {
  cameraSchema,
  detailSchema,
  poseSchema,
  summarySchema,
} from "@/lib/api/schemas";
function backend() {
  const values = new Map<string, string>();
  const storage = {
    getItem: (k: string) => values.get(k) || null,
    setItem: (k: string, v: string) => {
      values.set(k, v);
    },
  };
  return { mock: new MockBackend(storage), storage };
}
const login = (mock: MockBackend, username = "operator") =>
  mock.request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password: "demo" }),
  });
const action = (mock: MockBackend, name: string, key: string) =>
  mock.request("/incidents/INC-1042/actions", {
    method: "POST",
    body: JSON.stringify({ action: name }),
    headers: { "Idempotency-Key": key },
  });
describe("incident transport contract", () => {
  it("requires authentication and rejects invalid credentials", async () => {
    const { mock } = backend();
    await expect(mock.request("/summary")).rejects.toMatchObject({
      status: 401,
    });
    await expect(
      mock.request("/auth/login", {
        body: JSON.stringify({ username: "operator", password: "wrong" }),
      }),
    ).rejects.toMatchObject({ status: 401 });
  });
  it("persists the operator lifecycle, timeline, and summary across reloads", async () => {
    const { mock, storage } = backend();
    await login(mock);
    const initial = summarySchema.parse(await mock.request("/summary"));
    const acknowledged = detailSchema.parse(
      await action(mock, "ACKNOWLEDGE", "ack-1"),
    );
    expect(acknowledged.status).toBe("IN_PROGRESS");
    expect(acknowledged.acknowledgedAt).not.toBeNull();
    await action(mock, "DISPATCH_PATROL", "dispatch-1");
    const resolved = detailSchema.parse(
      await action(mock, "RESOLVE", "resolve-1"),
    );
    expect(resolved.events.map((e) => e.type)).toEqual([
      "DETECTED",
      "ACKNOWLEDGED",
      "PATROL_SIMULATED",
      "RESOLVED",
    ]);
    const reloaded = new MockBackend(storage);
    expect(
      detailSchema.parse(await reloaded.request("/incidents/INC-1042")).status,
    ).toBe("RESOLVED");
    expect(
      summarySchema.parse(await reloaded.request("/summary")).activeIncidents,
    ).toBe(initial.activeIncidents - 1);
  });
  it("replays identical keys without duplicating side effects and rejects key reuse", async () => {
    const { mock } = backend();
    await login(mock);
    const first = await action(mock, "ACKNOWLEDGE", "same");
    const retry = await action(mock, "ACKNOWLEDGE", "same");
    expect(retry).toEqual(first);
    await expect(action(mock, "RESOLVE", "same")).rejects.toMatchObject({
      status: 409,
    });
    expect(
      detailSchema.parse(await mock.request("/incidents/INC-1042")).events,
    ).toHaveLength(2);
  });
  it("rejects duplicate simulation and invalid transitions", async () => {
    const { mock } = backend();
    await login(mock);
    await expect(action(mock, "RESOLVE", "resolve")).rejects.toMatchObject({
      status: 409,
    });
    await action(mock, "ACKNOWLEDGE", "ack");
    await action(mock, "DISPATCH_PATROL", "dispatch");
    await expect(
      action(mock, "DISPATCH_PATROL", "dispatch-again"),
    ).rejects.toMatchObject({ status: 409 });
    const integrated = seedIncidents()[3];
    integrated.sourceMode = "ANALYSIS";
    expect(() => applyAction(integrated, "DISPATCH_PATROL", "Alex")).toThrow();
  });
  it("allows viewers to read and forbids direct mutation attempts", async () => {
    const { mock } = backend();
    await login(mock, "viewer");
    expect(await mock.request("/incidents/INC-1042")).toBeTruthy();
    await expect(action(mock, "ACKNOWLEDGE", "x")).rejects.toMatchObject({
      status: 403,
    });
  });
  it("exports matching filters, uses exclusive end dates, and omits pagination", async () => {
    const { mock } = backend();
    await login(mock);
    const params = incidentParams(
      new URLSearchParams(
        "severity=HIGH&cameraId=cam-1&status=OPEN&type=FALL&from=2026-12-01T08:00:00.000Z&to=2026-12-02T00:00:00.000Z&page=2&incidentId=INC-1042",
      ),
      false,
    );
    expect(params.has("page")).toBe(false);
    expect(params.has("incidentId")).toBe(false);
    const csv = String(await mock.request(`/incidents/export?${params}`));
    expect(csv).toContain("INC-1042");
    expect(csv).not.toContain("INC-1041");
    params.set("to", "2026-12-01T08:00:00.000Z");
    expect(
      String(await mock.request(`/incidents/export?${params}`)),
    ).not.toContain("INC-1042");
  });
  it("returns a missing incident error and obeys abort signals", async () => {
    const { mock } = backend();
    await login(mock);
    await expect(mock.request("/incidents/no-such-id")).rejects.toMatchObject({
      status: 404,
    });
    const controller = new AbortController();
    controller.abort();
    await expect(
      mock.request("/summary", { signal: controller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
  it("validates offline cameras and bounded pose windows", async () => {
    const { mock } = backend();
    await login(mock);
    const response = (await mock.request("/cameras")) as { items: unknown[] };
    expect(
      response.items.map((x) => cameraSchema.parse(x)).at(-1),
    ).toMatchObject({ status: "OFFLINE", sessionId: null, videoUrl: null });
    expect(
      poseSchema.parse(
        await mock.request("/sessions/session-1/pose?fromMs=0&toMs=10000"),
      ).frames,
    ).toHaveLength(100);
    await expect(
      mock.request("/sessions/session-1/pose?fromMs=0&toMs=30000"),
    ).rejects.toMatchObject({ status: 400 });
  });
});
describe("safe return paths", () => {
  it.each([
    "https://evil.test",
    "//evil.test",
    "/\\evil.test",
    "/login",
    "/incidents-other",
  ])("rejects %s", (path) => expect(safeReturnPath(path)).toBe("/overview"));
  it("retains a direct incident link", () =>
    expect(safeReturnPath("/incidents?incidentId=INC-1042")).toBe(
      "/incidents?incidentId=INC-1042",
    ));
});
