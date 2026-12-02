import { afterEach, describe, expect, it, vi } from "vitest";
import { api, incidentFeed } from "@/lib/api/client";
import { seedIncidents } from "@/lib/api/mock";
afterEach(() => vi.unstubAllGlobals());
describe("validated HTTP client", () => {
  it("rejects malformed backend responses instead of silently inventing values", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ onlineCameras: "many" })),
    );
    await expect(api.summary()).rejects.toMatchObject({
      status: 502,
      code: "INVALID_RESPONSE",
    });
  });
  it("uses credentialed no-store requests and forwards the action UUID", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json(seedIncidents()[0]));
    vi.stubGlobal("fetch", fetch);
    await api.action("INC-1042", "ACKNOWLEDGE", "same-action-uuid");
    expect(fetch.mock.calls[0][1]).toMatchObject({
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: { "Idempotency-Key": "same-action-uuid" },
    });
  });
  it("follows server pagination for camera/priority feeds", async () => {
    const items = seedIncidents();
    const fetch = vi.fn().mockImplementation(async (url: string) => {
      const page = Number(
        new URL(url, "http://local").searchParams.get("page"),
      );
      return Response.json({
        items: items.slice((page - 1) * 3, page * 3),
        total: 9,
        page,
        pageSize: 3,
      });
    });
    vi.stubGlobal("fetch", fetch);
    const result = await incidentFeed(new URLSearchParams("cameraId=cam-1"));
    expect(result.items).toHaveLength(9);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls[2][0]).toContain("page=3");
    expect(fetch.mock.calls[2][0]).toContain("cameraId=cam-1");
  });
});
