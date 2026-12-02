import type { PoseFrame } from "@/lib/api/schemas";
export const MAX_FRAME_DELTA_MS = 250;
export const MIN_POINT_CONFIDENCE = 0.5;
export const EDGES = [
  ["left_shoulder", "right_shoulder"],
  ["left_shoulder", "left_elbow"],
  ["left_elbow", "left_wrist"],
  ["right_shoulder", "right_elbow"],
  ["right_elbow", "right_wrist"],
  ["left_shoulder", "left_hip"],
  ["right_shoulder", "right_hip"],
  ["left_hip", "right_hip"],
  ["left_hip", "left_knee"],
  ["left_knee", "left_ankle"],
  ["right_hip", "right_knee"],
  ["right_knee", "right_ankle"],
  ["nose", "left_shoulder"],
  ["nose", "right_shoulder"],
] as const;
export function closestFrame(
  frames: PoseFrame[],
  timeMs: number,
): PoseFrame | null {
  let nearest: PoseFrame | null = null,
    delta = MAX_FRAME_DELTA_MS + 1;
  for (const frame of frames) {
    const distance = Math.abs(timeMs - frame.tMs);
    if (distance < delta) {
      nearest = frame;
      delta = distance;
    }
  }
  return delta <= MAX_FRAME_DELTA_MS ? nearest : null;
}
export function containRect(
  width: number,
  height: number,
  videoWidth: number,
  videoHeight: number,
) {
  if (!videoWidth || !videoHeight) return { x: 0, y: 0, width: 0, height: 0 };
  const scale = Math.min(width / videoWidth, height / videoHeight);
  return {
    x: (width - videoWidth * scale) / 2,
    y: (height - videoHeight * scale) / 2,
    width: videoWidth * scale,
    height: videoHeight * scale,
  };
}
export function drawPose(
  ctx: CanvasRenderingContext2D,
  frame: PoseFrame | null,
  width: number,
  height: number,
) {
  ctx.clearRect(0, 0, width, height);
  if (!frame) return;
  const scale = Math.max(1, width / 900);
  ctx.lineWidth = 2 * scale;
  ctx.font = `600 ${14 * scale}px Inter, sans-serif`;
  for (const track of frame.tracks) {
    const color = track.posture === "FALLEN" ? "#ff827b" : "#72e1bd";
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    const [x, y, w, h] = track.bbox;
    ctx.strokeRect(x * width, y * height, w * width, h * height);
    const label = `#${track.trackId} · ${track.posture}`;
    const labelWidth = ctx.measureText(label).width + 12 * scale;
    const labelY = Math.max(0, y * height - 24 * scale);
    ctx.fillRect(x * width, labelY, labelWidth, 22 * scale);
    ctx.fillStyle = "#101d25";
    ctx.fillText(label, x * width + 6 * scale, labelY + 16 * scale);
    ctx.fillStyle = color;
    const points = new Map(
      track.keypoints
        .filter((k) => k.score >= MIN_POINT_CONFIDENCE)
        .map((k) => [k.name, k]),
    );
    for (const [a, b] of EDGES) {
      const p = points.get(a),
        q = points.get(b);
      if (!p || !q) continue;
      ctx.beginPath();
      ctx.moveTo(p.x * width, p.y * height);
      ctx.lineTo(q.x * width, q.y * height);
      ctx.stroke();
    }
    for (const point of points.values()) {
      ctx.beginPath();
      ctx.arc(point.x * width, point.y * height, 3 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
