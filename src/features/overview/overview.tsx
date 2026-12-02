"use client";
import Link from "next/link";
import {
  Activity,
  Camera,
  Clock3,
  Radio,
  ShieldCheck,
  TriangleAlert,
  Users,
} from "lucide-react";
import {
  useActiveIncidents,
  useCameras,
  useSummary,
  useUrlState,
} from "@/lib/api/hooks";
import {
  Badge,
  duration,
  ErrorState,
  human,
  Loading,
  timestamp,
} from "@/components/ui";
import { VideoPlayer } from "@/features/monitoring/video-player";
import { CameraStrip } from "./camera-strip";
export function Overview() {
  const cameras = useCameras(),
    summary = useSummary(),
    alerts = useActiveIncidents();
  const { params, setParams } = useUrlState();
  const selected =
    cameras.data?.items.find((c) => c.id === params.get("cameraId")) ||
    (params.has("cameraId") ? undefined : cameras.data?.items[0]);
  const priority = alerts.data?.items
    .filter((i) => i.status !== "RESOLVED")
    .sort(
      (a, b) =>
        Number(b.severity === "HIGH") - Number(a.severity === "HIGH") ||
        b.detectedAt.localeCompare(a.detectedAt),
    );
  const s = summary.data;
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">MOUNTAIN OPERATIONS</p>
          <h1>Resort Overview</h1>
          <p>Your mountain at a glance. Every camera, every incident.</p>
        </div>
        <Link href="/monitoring" className="button secondary">
          <Radio size={16} />
          Open monitoring
        </Link>
      </div>
      {summary.error ? (
        <ErrorState
          error={summary.error}
          retry={() => void summary.refetch()}
        />
      ) : (
        <div className="metric-grid">
          {[
            {
              label: "Active cameras",
              value: s ? `${s.onlineCameras}` : "—",
              suffix: s ? `/ ${s.totalCameras}` : "",
              note: s
                ? `${s.totalCameras - s.onlineCameras} offline · camera availability`
                : "Loading camera availability",
              icon: Camera,
              color: "mint",
            },
            {
              label: "Skiers on slopes",
              value: s?.activeTracks ?? "—",
              note: "Estimate · camera-scoped tracks",
              icon: Users,
              color: "mint",
            },
            {
              label: "Active incidents",
              value: s?.activeIncidents ?? "—",
              note: s
                ? `${s.counts.open} open · ${s.counts.inProgress} in progress`
                : "Open + in progress",
              icon: TriangleAlert,
              color: "coral",
            },
            {
              label: "Avg. response time",
              value: duration(s?.avgResponseSeconds ?? null),
              note: "Detection to first acknowledgment",
              icon: Clock3,
              color: "amber",
            },
          ].map(({ label, value, suffix, note, icon: Icon, color }) => (
            <section className="metric-card" key={label}>
              <div>
                <span>{label}</span>
                <Icon className={color} size={19} />
              </div>
              <strong>
                {value}
                <small>{suffix}</small>
              </strong>
              <p>{note}</p>
            </section>
          ))}
        </div>
      )}
      <div className="overview-grid">
        <section className="panel camera-panel">
          <div className="panel-heading">
            <div>
              <h2>
                <VideoIcon />
                Camera overview
              </h2>
              <p>
                {selected
                  ? `${selected.name} · ${selected.zone}`
                  : "Select a camera to inspect its feed"}
              </p>
            </div>
            {selected && (
              <Link
                className="text-link"
                href={`/monitoring?cameraId=${encodeURIComponent(selected.id)}`}
              >
                Monitor camera
              </Link>
            )}
          </div>
          {cameras.isPending ? (
            <Loading />
          ) : cameras.error ? (
            <ErrorState
              error={cameras.error}
              retry={() => void cameras.refetch()}
            />
          ) : selected ? (
            <VideoPlayer
              key={`${selected.id}:${selected.sessionId}:${selected.status}:${selected.videoUrl}`}
              camera={selected}
            />
          ) : (
            <div className="empty">
              {params.has("cameraId")
                ? "The selected camera was not found. Choose another camera below."
                : "No cameras have been configured."}
            </div>
          )}
          {cameras.data && (
            <CameraStrip
              cameras={cameras.data.items}
              selectedId={selected?.id}
              onSelect={(id) => setParams({ cameraId: id })}
            />
          )}
        </section>
        <section className="panel alerts-panel">
          <div className="panel-heading">
            <div>
              <h2>
                <TriangleAlert size={18} className="coral" />
                Priority alerts
              </h2>
              <p>Active incidents · highest priority first</p>
            </div>
            <span className="count-pill">{priority?.length ?? "—"}</span>
          </div>
          {alerts.isPending ? (
            <Loading />
          ) : alerts.error ? (
            <ErrorState
              error={alerts.error}
              retry={() => void alerts.refetch()}
            />
          ) : !priority?.length ? (
            <div className="empty">
              <ShieldCheck size={30} />
              <strong>All clear</strong>
              <p>No active incidents to review.</p>
            </div>
          ) : (
            <div className="alert-list">
              {priority.map((incident) => (
                <Link
                  className="alert-card"
                  key={incident.id}
                  href={`/incidents?incidentId=${encodeURIComponent(incident.id)}`}
                >
                  <div className="alert-top">
                    <Badge value={incident.severity} />
                    <span>{incident.id}</span>
                  </div>
                  <h3>{human(incident.type)} detected</h3>
                  <p>
                    {incident.cameraName} <span>·</span> Track #
                    {incident.trackId}
                  </p>
                  <div className="alert-bottom">
                    <span>{timestamp(incident.detectedAt)}</span>
                    <Badge value={incident.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
          <Link href="/incidents" className="alerts-footer">
            View incident center
          </Link>
        </section>
      </div>
      <div className="operational-note">
        <Activity size={18} />
        <div>
          <strong>Camera-scoped awareness</strong>
          <p>
            Track estimates may count the same skier across cameras. Confirm
            detections before taking action.
          </p>
        </div>
        <span className="muted">Human judgment. AI assistance.</span>
      </div>
    </>
  );
}
function VideoIcon() {
  return <Camera size={18} />;
}
