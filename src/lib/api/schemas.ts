import { z } from "zod";
const id = z.string().min(1);
const utc = z.string().datetime();
const unit = z.number().min(0).max(1);
export const statusSchema = z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]);
export const severitySchema = z.enum(["HIGH", "MEDIUM"]);
export const typeSchema = z.enum(["FALL", "PROLONGED_INACTIVITY"]);
export const actionSchema = z.enum([
  "ACKNOWLEDGE",
  "DISPATCH_PATROL",
  "RESOLVE",
]);
export const userSchema = z.object({
  id,
  displayName: z.string(),
  role: z.enum(["OPERATOR", "VIEWER"]),
});
export const cameraSchema = z.object({
  id,
  name: z.string(),
  zone: z.string(),
  status: z.enum(["ONLINE", "OFFLINE"]),
  sessionId: id.nullable(),
  videoUrl: z.string().nullable(),
  posterUrl: z.string().nullable(),
  sourceMode: z.enum(["DEMO", "ANALYSIS"]),
  sourceFps: z.number().positive().nullable(),
  analysisFps: z.number().positive().nullable(),
});
export const poseFrameSchema = z.object({
  tMs: z.number().int().nonnegative(),
  tracks: z.array(
    z.object({
      trackId: id,
      bbox: z.tuple([unit, unit, unit, unit]),
      keypoints: z.array(
        z.object({ name: z.string(), x: unit, y: unit, score: unit }),
      ),
      posture: z.enum(["UPRIGHT", "FALLEN", "UNKNOWN"]),
    }),
  ),
});
export const incidentSchema = z.object({
  id,
  cameraId: id,
  sessionId: id,
  cameraName: z.string(),
  zone: z.string(),
  trackId: id,
  type: typeSchema,
  severity: severitySchema,
  status: statusSchema,
  confidence: unit.nullable(),
  sourceMode: z.enum(["DEMO", "ANALYSIS"]),
  detectedAt: utc,
  videoTimeMs: z.number().int().nonnegative(),
  acknowledgedAt: utc.nullable(),
  resolvedAt: utc.nullable(),
  snapshotUrl: z.string().nullable(),
});
export const eventSchema = z.object({
  id,
  type: z.enum(["DETECTED", "ACKNOWLEDGED", "PATROL_SIMULATED", "RESOLVED"]),
  at: utc,
  actorName: z.string().nullable(),
  note: z.string().nullable(),
});
export const detailSchema = incidentSchema.extend({
  events: z.array(eventSchema),
});
export const summarySchema = z.object({
  onlineCameras: z.number().int().nonnegative(),
  totalCameras: z.number().int().nonnegative(),
  activeTracks: z.number().int().nonnegative(),
  activeIncidents: z.number().int().nonnegative(),
  avgResponseSeconds: z.number().nonnegative().nullable(),
  counts: z.object({
    open: z.number().int().nonnegative(),
    inProgress: z.number().int().nonnegative(),
    resolved: z.number().int().nonnegative(),
  }),
});
export const cameraListSchema = z.object({ items: z.array(cameraSchema) });
export const incidentListSchema = z.object({
  items: z.array(incidentSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export const poseSchema = z.object({ frames: z.array(poseFrameSchema) });
export type Camera = z.infer<typeof cameraSchema>;
export type PoseFrame = z.infer<typeof poseFrameSchema>;
export type Incident = z.infer<typeof incidentSchema>;
export type IncidentDetail = z.infer<typeof detailSchema>;
export type User = z.infer<typeof userSchema>;
export type Action = z.infer<typeof actionSchema>;
