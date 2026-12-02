import { describe, expect, it, vi } from "vitest";
import {
  closestFrame,
  containRect,
  drawPose,
} from "@/features/monitoring/pose";
import { makePoseFrames } from "@/lib/api/mock";
import { poseFrameSchema } from "@/lib/api/schemas";
describe("video-space overlay alignment", () => {
  it("selects the closest frame within exactly 250 milliseconds", () => {
    const frames = makePoseFrames(1000, 2000);
    expect(closestFrame(frames, 1151)?.tMs).toBe(1200);
    expect(closestFrame(frames, 750)?.tMs).toBe(1000);
    expect(closestFrame(frames, 749)).toBeNull();
    expect(closestFrame([], 1000)).toBeNull();
  });
  it("accounts for vertical and horizontal letterboxing and fullscreen", () => {
    expect(containRect(800, 600, 1920, 1080)).toEqual({
      x: 0,
      y: 75,
      width: 800,
      height: 450,
    });
    expect(containRect(1920, 1080, 640, 480)).toEqual({
      x: 240,
      y: 0,
      width: 1440,
      height: 1080,
    });
    expect(containRect(100, 100, 0, 0).width).toBe(0);
  });
  it("omits a low-confidence keypoint and all incident edges", () => {
    const ctx = {
      clearRect: vi.fn(),
      strokeRect: vi.fn(),
      measureText: () => ({ width: 100 }),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
    };
    const frame = makePoseFrames(1000, 1100)[0];
    drawPose(ctx as unknown as CanvasRenderingContext2D, frame, 1000, 500);
    expect(ctx.arc).toHaveBeenCalledTimes(12);
    expect(ctx.lineTo).toHaveBeenCalledTimes(13);
    expect(ctx.strokeRect).toHaveBeenCalledWith(
      210.00000000000003,
      175,
      120,
      140,
    );
    drawPose(ctx as unknown as CanvasRenderingContext2D, null, 1000, 500);
    expect(ctx.clearRect).toHaveBeenLastCalledWith(0, 0, 1000, 500);
  });
  it("rejects malformed normalized coordinates and non-integer timestamps", () => {
    const frame = makePoseFrames(0, 100)[0];
    expect(poseFrameSchema.safeParse({ ...frame, tMs: 0.5 }).success).toBe(
      false,
    );
    frame.tracks[0].bbox[0] = 2;
    expect(poseFrameSchema.safeParse(frame).success).toBe(false);
  });
});
