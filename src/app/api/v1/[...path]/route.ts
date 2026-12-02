import { NextRequest } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const allowed =
  /^(cameras|summary|events|auth\/(login|me|logout)|sessions\/[^/]+\/pose|incidents(\/export|\/[^/]+(\/actions)?)?)$/;
async function proxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const path = (await context.params).path.map(encodeURIComponent).join("/");
  if (!allowed.test(path))
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Unknown API route." } },
      { status: 404 },
    );
  const upstream = process.env.API_UPSTREAM_URL;
  if (!upstream)
    return Response.json(
      {
        error: {
          code: "NOT_CONFIGURED",
          message:
            "Backend is not configured. Set API_UPSTREAM_URL or explicitly enable mock mode.",
        },
      },
      { status: 503 },
    );
  if (
    request.method !== "GET" &&
    request.headers.get("origin") &&
    request.headers.get("origin") !== request.nextUrl.origin
  )
    return Response.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Cross-origin writes are not allowed.",
        },
      },
      { status: 403 },
    );
  const headers = new Headers();
  for (const key of [
    "cookie",
    "content-type",
    "accept",
    "idempotency-key",
    "last-event-id",
  ]) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  try {
    const response = await fetch(
      `${upstream.replace(/\/$/, "")}/api/v1/${path}${request.nextUrl.search}`,
      {
        method: request.method,
        headers,
        body: request.method === "GET" ? undefined : await request.text(),
        signal: request.signal,
        cache: "no-store",
        redirect: "manual",
      },
    );
    const out = new Headers({
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    });
    out.set(
      "Content-Type",
      response.headers.get("content-type") || "application/json",
    );
    for (const cookie of response.headers.getSetCookie())
      out.append("Set-Cookie", cookie.replace(/;\s*Domain=[^;]+/gi, ""));
    const disposition = response.headers.get("content-disposition");
    if (disposition) out.set("Content-Disposition", disposition);
    return new Response(response.body, {
      status: response.status,
      headers: out,
    });
  } catch {
    return Response.json(
      {
        error: {
          code: "UPSTREAM_UNAVAILABLE",
          message:
            "The backend is unavailable. Check the connection and retry.",
        },
      },
      { status: 502 },
    );
  }
}
export { proxy as GET, proxy as POST };
