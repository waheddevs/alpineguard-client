import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
let recording: Buffer;
test.beforeAll(async ({ browser }) => {
  // A real, local WebM recording of a clearly labelled calibration surface, not resort footage.
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: ".qa/media", size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();
  const video = page.video()!;
  await page.setContent(
    '<html><body style="margin:0;background:#182d3c;color:#afddce;font:24px sans-serif;display:grid;place-items:center;height:100vh"><div style="border:2px solid #7ce5c1;padding:60px;text-align:center">SYNTHETIC VIDEO CALIBRATION<br/><small>1280 × 720 · automated acceptance fixture</small><p id="clock"></p></div><script>setInterval(()=>document.getElementById("clock").textContent=(performance.now()/1000).toFixed(1)+" s",50)</script></body></html>',
  );
  await page.waitForTimeout(13000);
  await context.close();
  recording = await readFile(await video.path());
});
async function openMedia(page: Page, fallback = false) {
  if (fallback)
    await page.addInitScript(() => {
      Object.defineProperty(
        HTMLVideoElement.prototype,
        "requestVideoFrameCallback",
        { value: undefined },
      );
    });
  await page.route("**/test-recording.webm", (route) => {
    const range = route
      .request()
      .headers()
      .range?.match(/bytes=(\d+)-(\d*)/);
    if (!range)
      return route.fulfill({
        status: 200,
        contentType: "video/webm",
        headers: { "Accept-Ranges": "bytes" },
        body: recording,
      });
    const start = Number(range[1]),
      end = range[2]
        ? Math.min(Number(range[2]), recording.length - 1)
        : recording.length - 1;
    return route.fulfill({
      status: 206,
      contentType: "video/webm",
      headers: {
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${start}-${end}/${recording.length}`,
      },
      body: recording.subarray(start, end + 1),
    });
  });
  await page.goto("/monitoring?cameraId=cam-1");
  await page.getByLabel("Username").fill("operator");
  await page.getByLabel("Password").fill("demo");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator("video")).toBeVisible();
  await expect(page.getByText("1280 × 720", { exact: false })).toBeVisible();
}
async function aligned(page: Page) {
  // Viewport/fullscreen changes settle on the next layout/ResizeObserver tick.
  // Retry the same strict geometry checks instead of reading a pre-paint frame.
  await expect(async () => {
    const metrics = await page.evaluate(() => {
      const v = document.querySelector("video")!;
      const c = document.querySelector("canvas")!;
      const stage = v.getBoundingClientRect(),
        canvas = c.getBoundingClientRect();
      const scale = Math.min(
        stage.width / v.videoWidth,
        stage.height / v.videoHeight,
      );
      return {
        expectedX: stage.x + (stage.width - v.videoWidth * scale) / 2,
        expectedY: stage.y + (stage.height - v.videoHeight * scale) / 2,
        expectedWidth: v.videoWidth * scale,
        expectedHeight: v.videoHeight * scale,
        x: canvas.x,
        y: canvas.y,
        width: canvas.width,
        height: canvas.height,
        frameTime: Number(c.dataset.frameTime),
        videoTime: v.currentTime * 1000,
      };
    });
    expect(metrics.x).toBeCloseTo(metrics.expectedX, 0);
    expect(metrics.y).toBeCloseTo(metrics.expectedY, 0);
    expect(metrics.width).toBeCloseTo(metrics.expectedWidth, 0);
    expect(metrics.height).toBeCloseTo(metrics.expectedHeight, 0);
    expect(Math.abs(metrics.frameTime - metrics.videoTime)).toBeLessThanOrEqual(
      250,
    );
  }).toPass({ timeout: 3000, intervals: [16, 50, 100] });
}
for (const fallback of [false, true])
  test(`overlay aligns through seeking, resize, fullscreen and camera changes (${fallback ? "animation fallback" : "video callback"})`, async ({
    page,
  }) => {
    await openMedia(page, fallback);
    await page
      .getByRole("button", { name: "Play recording", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Pause video", exact: true }),
    ).toBeEnabled();
    await page
      .getByRole("button", { name: "Pause video", exact: true })
      .click();
    await page.getByRole("slider", { name: "Seek video" }).fill("6");
    await expect(page.getByTestId("pose-overlay")).toHaveAttribute(
      "data-frame-time",
      "6000",
    );
    await aligned(page);
    await expect(
      page.getByRole("link", { name: "Review Incident" }),
    ).toHaveAttribute("href", "/incidents?incidentId=INC-1042");
    await page.setViewportSize({ width: 900, height: 800 });
    await aligned(page);
    await page.getByRole("button", { name: "Toggle fullscreen" }).click();
    await expect
      .poll(() => page.evaluate(() => Boolean(document.fullscreenElement)))
      .toBe(true);
    await aligned(page);
    await page.getByRole("button", { name: "Toggle fullscreen" }).click();
    await page.getByRole("slider", { name: "Seek video" }).fill("10.5");
    await expect(page.getByTestId("pose-overlay")).toHaveAttribute(
      "data-frame-time",
      "10500",
    );
    await aligned(page);
    await expect(
      page.getByRole("link", { name: "Review Incident" }),
    ).toHaveAttribute("href", "/incidents?incidentId=INC-1039");
    await page
      .getByRole("button", { name: "Pose overlay", exact: true })
      .click();
    await expect(page.getByTestId("pose-overlay")).toHaveAttribute(
      "data-frame-time",
      "",
    );
    await expect(page.getByText("Pose overlay off")).toBeVisible();
    await page
      .getByRole("button", { name: "Pose overlay", exact: true })
      .click();
    await expect(page.getByTestId("pose-overlay")).toHaveAttribute(
      "data-frame-time",
      "10500",
    );
    await page.getByRole("button", { name: /CAM 02/ }).click();
    await expect(page).toHaveURL(/cameraId=cam-2/);
    await expect(
      page.getByRole("heading", { name: "Waiting for a detection" }),
    ).toBeVisible();
    await expect(page.locator("video")).toHaveJSProperty("currentTime", 0);
    await page.getByRole("slider", { name: "Seek video" }).fill("7");
    await expect(
      page.getByRole("link", { name: "Review Incident" }),
    ).toHaveAttribute("href", "/incidents?incidentId=INC-1041");
  });
