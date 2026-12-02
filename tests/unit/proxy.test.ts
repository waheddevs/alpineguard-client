import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/v1/[...path]/route";
const context = (path: string[]) => ({ params: Promise.resolve({ path }) });
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("same-origin backend proxy", () => {
  it("fails truthfully when the backend is not configured", async () => {
    vi.stubEnv("API_UPSTREAM_URL", "");
    const result = await GET(
      new NextRequest("http://localhost/api/v1/summary"),
      context(["summary"]),
    );
    expect(result.status).toBe(503);
    expect(await result.json()).toMatchObject({
      error: { code: "NOT_CONFIGURED" },
    });
  });
  it("forwards credentials and idempotency keys, and relays same-origin cookies", async () => {
    vi.stubEnv("API_UPSTREAM_URL", "https://backend.test");
    const fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie":
            "session=abc; Domain=backend.test; Path=/; HttpOnly; Secure; SameSite=Lax",
        },
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const request = new NextRequest(
      "http://localhost/api/v1/incidents/INC-1/actions",
      {
        method: "POST",
        headers: {
          cookie: "session=old",
          origin: "http://localhost",
          "Idempotency-Key": "action-key",
          "Content-Type": "application/json",
        },
        body: '{"action":"ACKNOWLEDGE"}',
      },
    );
    const response = await POST(
      request,
      context(["incidents", "INC-1", "actions"]),
    );
    expect(fetch.mock.calls[0][0]).toBe(
      "https://backend.test/api/v1/incidents/INC-1/actions",
    );
    const options = fetch.mock.calls[0][1];
    expect(options.headers.get("cookie")).toBe("session=old");
    expect(options.headers.get("idempotency-key")).toBe("action-key");
    expect(options.body).toBe('{"action":"ACKNOWLEDGE"}');
    expect(response.headers.get("set-cookie")).toBe(
      "session=abc; Path=/; HttpOnly; Secure; SameSite=Lax",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
  it("preserves SSE framing and reconnect last-event-id without buffering", async () => {
    vi.stubEnv("API_UPSTREAM_URL", "https://backend.test");
    const content = 'event: incident.changed\ndata: {"incidentId":"INC-1"}\n\n';
    const fetch = vi.fn().mockResolvedValue(
      new Response(content, {
        headers: { "Content-Type": "text/event-stream" },
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const result = await GET(
      new NextRequest("http://localhost/api/v1/events", {
        headers: { "Last-Event-ID": "42" },
      }),
      context(["events"]),
    );
    expect(fetch.mock.calls[0][1].headers.get("last-event-id")).toBe("42");
    expect(result.headers.get("x-accel-buffering")).toBe("no");
    expect(await result.text()).toBe(content);
  });
  it("rejects cross-origin writes and disallowed routes", async () => {
    vi.stubEnv("API_UPSTREAM_URL", "https://backend.test");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const result = await POST(
      new NextRequest("http://localhost/api/v1/auth/logout", {
        method: "POST",
        headers: { origin: "https://other.test" },
      }),
      context(["auth", "logout"]),
    );
    expect(result.status).toBe(403);
    expect(
      (
        await GET(
          new NextRequest("http://localhost/api/v1/admin"),
          context(["admin"]),
        )
      ).status,
    ).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });
});
