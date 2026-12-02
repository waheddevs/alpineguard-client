import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  Radio,
  VideoOff,
} from "lucide-react";
import type { Incident } from "@/lib/api/schemas";
export const human = (value: string) =>
  value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^\w/, (c) => c.toUpperCase());
export function Badge({ value }: { value: string }) {
  const warning = ["HIGH", "OPEN", "OFFLINE", "FALLEN"].includes(value),
    amber = ["MEDIUM", "IN_PROGRESS", "UNKNOWN"].includes(value);
  const Icon = warning ? AlertTriangle : amber ? Clock3 : CheckCircle2;
  return (
    <span className={`badge ${warning ? "coral" : amber ? "amber" : "mint"}`}>
      <Icon size={12} aria-hidden />
      {human(value)}
    </span>
  );
}
export function Loading({ label = "Loading dashboard…" }: { label?: string }) {
  return (
    <div className="empty" role="status">
      <LoaderCircle className="spin" size={24} />
      <p>{label}</p>
    </div>
  );
}
export function ErrorState({
  error,
  retry,
}: {
  error: Error | null;
  retry?: () => void;
}) {
  return (
    <div className="error-state" role="alert">
      <AlertTriangle size={20} />
      <div>
        <strong>Unable to load data</strong>
        <p>{error?.message || "Please try again."}</p>
        {retry && (
          <button className="button secondary small" onClick={retry}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
export function MediaUnavailable({ offline = false }: { offline?: boolean }) {
  return (
    <div className="media-unavailable">
      <VideoOff size={36} strokeWidth={1.3} />
      <strong>{offline ? "Camera offline" : "Media unavailable"}</strong>
      <p>
        {offline
          ? "The camera is not sending a video feed."
          : "No playable recording is configured for this camera."}
      </p>
      <span>Video and pose overlays will appear when media is available.</span>
    </div>
  );
}
export function SourceLabel({ mode }: { mode: Incident["sourceMode"] }) {
  return (
    <span className="source-label">
      <Radio size={12} />
      {mode === "DEMO" ? "Demo Feed" : "Recorded Analysis"}
    </span>
  );
}
export function timestamp(value: string) {
  return (
    new Intl.DateTimeFormat("en-GB", {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone: "UTC",
    }).format(new Date(value)) + " UTC"
  );
}
export function duration(seconds: number | null) {
  if (seconds === null) return "—";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600)
    return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
  if (seconds < 86400)
    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.floor(seconds / 86400)}d ${Math.floor((seconds % 86400) / 3600)}h`;
}
