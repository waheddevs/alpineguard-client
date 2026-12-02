import { test, expect } from "@playwright/test";
import { seedIncidents } from "../../src/lib/api/mock";
test.use({ baseURL: "http://localhost:3101" });
test("SSE changes, reconnect invalidation, offline polling and service errors", async ({
  page,
}) => {
  let active = 5,
    summaryCalls = 0,
    failSummary = false;
  const incidents = seedIncidents();
  await page.addInitScript(() => {
    class TestEventSource extends EventTarget {
      onopen: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        super();
        (window as unknown as { testEvents: TestEventSource }).testEvents =
          this;
        setTimeout(() => this.onopen?.(), 25);
      }
      close() {}
    }
    Object.defineProperty(window, "EventSource", { value: TestEventSource });
  });
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const endpoint = url.pathname.replace("/api/v1", "");
    const fulfill = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (endpoint === "/auth/me")
      return fulfill({
        user: {
          id: "op",
          displayName: "Integrated operator",
          role: "OPERATOR",
        },
      });
    if (endpoint === "/summary") {
      summaryCalls++;
      return failSummary
        ? fulfill(
            {
              error: {
                code: "UPSTREAM_UNAVAILABLE",
                message: "Backend disconnected for acceptance test.",
              },
            },
            503,
          )
        : fulfill({
            onlineCameras: 0,
            totalCameras: 0,
            activeTracks: 0,
            activeIncidents: active,
            avgResponseSeconds: null,
            counts: { open: active, inProgress: 0, resolved: 4 },
          });
    }
    if (endpoint === "/cameras") return fulfill({ items: [] });
    if (endpoint === "/incidents") {
      const items = incidents.filter(
        (i) =>
          !url.searchParams.get("status") ||
          i.status === url.searchParams.get("status"),
      );
      return fulfill({ items, total: items.length, page: 1, pageSize: 100 });
    }
    return fulfill(
      { error: { code: "NOT_FOUND", message: "Unknown test route." } },
      404,
    );
  });
  await page.goto("/overview");
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  await expect(page.getByText("DEMO MODE", { exact: true })).toHaveCount(0);
  await expect(
    page.getByText("No cameras have been configured."),
  ).toBeVisible();
  const metric = page
    .locator(".metric-card")
    .filter({ hasText: "Active incidents" });
  await expect(metric.locator("strong")).toHaveText("5");
  active = 6;
  await page.evaluate(() =>
    (window as unknown as { testEvents: EventTarget }).testEvents.dispatchEvent(
      new MessageEvent("incident.changed", {
        data: JSON.stringify({ incidentId: "INC-1042" }),
      }),
    ),
  );
  await expect(metric.locator("strong")).toHaveText("6");
  await expect(page.locator('[aria-live="polite"]')).toContainText("INC-1042");
  const before = summaryCalls;
  await page.evaluate(() =>
    (
      window as unknown as { testEvents: { onerror: () => void } }
    ).testEvents.onerror(),
  );
  await expect(
    page.getByText("Reconnecting · polling", { exact: true }),
  ).toBeVisible();
  active = 7;
  await expect(metric.locator("strong")).toHaveText("7");
  expect(summaryCalls).toBeGreaterThan(before);
  active = 8;
  await page.evaluate(() =>
    (
      window as unknown as { testEvents: { onopen: () => void } }
    ).testEvents.onopen(),
  );
  await expect(metric.locator("strong")).toHaveText("8");
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  failSummary = true;
  await page.evaluate(() =>
    (
      window as unknown as { testEvents: { onopen: () => void } }
    ).testEvents.onopen(),
  );
  await expect(
    page.getByText("Backend disconnected for acceptance test."),
  ).toBeVisible();
  failSummary = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(metric.locator("strong")).toHaveText("8");
});
test("real mode without upstream reports configuration dependency, never fixtures", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Username").fill("operator");
  await page.getByLabel("Password").fill("demo");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator(".form-error")).toContainText(
    "Backend is not configured",
  );
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText("Demo environment", { exact: true })).toHaveCount(
    0,
  );
});
