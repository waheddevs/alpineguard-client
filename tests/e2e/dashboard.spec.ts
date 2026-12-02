import { test, expect, type Page } from "@playwright/test";
import { MOCK_STORAGE_KEY } from "../../src/lib/api/mock";
async function login(page: Page, username = "operator", path = "/overview") {
  await page.goto(path);
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill("demo");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(path.replace("?", "\\?")));
}
test("overview camera selection, direct alert link, history and unavailable states", async ({
  page,
}) => {
  await login(page);
  await expect(
    page.getByRole("heading", { name: "Resort Overview" }),
  ).toBeVisible();
  await expect(page.getByText("DEMO MODE", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /CAM 02/ }).click();
  await expect(page).toHaveURL(/cameraId=cam-2/);
  await expect(
    page.getByText("Media unavailable", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /CAM 04/ }).click();
  await expect(page.getByText("Camera offline", { exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/cameraId=cam-2/);
  await page.locator("a.alert-card").first().click();
  await expect(page).toHaveURL(/incidents\?incidentId=INC-1042/);
  await expect(
    page.getByRole("complementary", { name: "Selected incident" }),
  ).toContainText("INC-1042");
  await page.reload();
  await expect(page.getByRole("heading", { name: "INC-1042" })).toBeVisible();
});
test("operator lifecycle persists and updates timeline and summary", async ({
  page,
}) => {
  await login(page, "operator", "/incidents?incidentId=INC-1042");
  const detail = page.getByRole("complementary", { name: "Selected incident" });
  await detail
    .getByRole("button", { name: "Acknowledge incident", exact: true })
    .click();
  await expect(
    detail.getByText("Incident acknowledged.", { exact: true }),
  ).toBeVisible();
  await detail
    .getByRole("button", { name: "Simulate patrol dispatch", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "No message will be sent to a real patrol",
  );
  await page.getByRole("button", { name: "Confirm simulation" }).click();
  await expect(
    detail.getByText("Patrol dispatch simulated", { exact: true }),
  ).toBeVisible();
  await expect(
    detail.getByRole("button", {
      name: "Simulate patrol dispatch",
      exact: true,
    }),
  ).toBeDisabled();
  await detail
    .getByRole("button", { name: "Resolve incident", exact: true })
    .click();
  await expect(
    detail.getByText("Incident resolved.", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    detail.getByRole("button", { name: "Resolve incident", exact: true }),
  ).toBeDisabled();
  await expect(detail.locator(".timeline")).toContainText("Resolved");
  await expect(
    page.getByRole("button", { name: "5 Resolved", exact: true }),
  ).toBeVisible();
});
test("viewer cannot invoke actions and safely returns to a direct link", async ({
  page,
}) => {
  await login(page, "viewer", "/incidents?incidentId=INC-1042");
  await expect(
    page.getByRole("button", { name: "Acknowledge incident" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Simulate patrol dispatch" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Resolve incident" }),
  ).toBeDisabled();
  await expect(
    page.getByText("Read-only viewer · operator actions unavailable"),
  ).toBeVisible();
});
test("all filters survive reload and CSV uses the active filter scope", async ({
  page,
}) => {
  await login(page, "operator", "/incidents");
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("OPEN");
  await page
    .getByRole("combobox", { name: "Severity", exact: true })
    .selectOption("HIGH");
  await page
    .getByRole("combobox", { name: "Type", exact: true })
    .selectOption("FALL");
  await page
    .getByRole("combobox", { name: "Camera", exact: true })
    .selectOption("cam-1");
  await page.getByLabel("From date").fill("2026-12-01");
  await page.getByLabel("To date").fill("2026-12-02");
  await page.reload();
  await expect(
    page.getByRole("combobox", { name: "Camera", exact: true }),
  ).toHaveValue("cam-1");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  let csv = "";
  for await (const chunk of stream!) csv += chunk.toString();
  expect(csv).toContain("INC-1042");
  expect(csv).not.toContain("INC-1041");
  await page
    .getByRole("combobox", { name: "Camera", exact: true })
    .selectOption("cam-4");
  await expect(
    page.getByRole("heading", { name: "No incidents found" }),
  ).toBeVisible();
});
test("conflicting update refreshes detail instead of repeating the action", async ({
  page,
}) => {
  await login(page, "operator", "/incidents?incidentId=INC-1042");
  await expect(
    page.getByRole("button", { name: "Acknowledge incident" }),
  ).toBeEnabled();
  await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key)!);
    const incident = state.incidents.find(
      (i: { id: string }) => i.id === "INC-1042",
    );
    incident.status = "RESOLVED";
    incident.resolvedAt = new Date().toISOString();
    localStorage.setItem(key, JSON.stringify(state));
  }, MOCK_STORAGE_KEY);
  await page.getByRole("button", { name: "Acknowledge incident" }).click();
  await expect(
    page.getByText(
      "Another update changed this incident. Its current state has been refreshed.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Acknowledge incident" }),
  ).toBeDisabled();
});
test("expired authentication redirects to login with a safe return path", async ({
  page,
}) => {
  await login(page);
  await expect(page.getByRole("button", { name: /CAM 01/ })).toBeVisible();
  await expect(page.locator("a.alert-card")).toHaveCount(5);
  await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key)!);
    state.user = null;
    localStorage.setItem(key, JSON.stringify(state));
  }, MOCK_STORAGE_KEY);
  // The expected client-side auth redirect can abort waiting for the old
  // document's load event. Wait for its commit, then assert the destination.
  await page.reload({ waitUntil: "commit" });
  await expect(page).toHaveURL(/\/login\?returnTo=%2Foverview/);
  await page.goto("/login?returnTo=https://example.com");
  await page.getByLabel("Username").fill("operator");
  await page.getByLabel("Password").fill("demo");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/overview$/);
});
test("desktop and narrow layouts keep navigation and tables accessible", async ({
  page,
}) => {
  await login(page);
  await page.screenshot({
    path: "test-results/overview-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("link", { name: "Live Monitoring", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Waiting for a detection" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/monitoring-desktop.png",
    fullPage: true,
  });
  await page.goto("/incidents?incidentId=INC-1042");
  await expect(page.getByRole("heading", { name: "INC-1042" })).toBeVisible();
  await page.screenshot({
    path: "test-results/incidents-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Open navigation" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/incidents-mobile.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .getByRole("link", { name: "Resort Overview", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Resort Overview" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/overview-mobile.png",
    fullPage: true,
  });
});
