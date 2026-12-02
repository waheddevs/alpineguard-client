"use client";
import Link from "next/link";
import { useState } from "react";
import { Crosshair, ScanLine, Video } from "lucide-react";
import {
  useCameraIncidents,
  useCameras,
  useIncident,
  useUrlState,
} from "@/lib/api/hooks";
import { Badge, ErrorState, human, Loading, timestamp } from "@/components/ui";
import type { Camera, Incident } from "@/lib/api/schemas";
import { CameraStrip } from "@/features/overview/camera-strip";
import { Timeline } from "@/features/incidents/incident-detail";
import { VideoPlayer } from "./video-player";
export function matchingDetection(
  items: Incident[],
  camera: Camera,
  timeMs: number | null,
) {
  if (timeMs === null || !camera.videoUrl || camera.status === "OFFLINE")
    return undefined;
  return items
    .filter(
      (i) =>
        i.cameraId === camera.id &&
        i.sessionId === camera.sessionId &&
        timeMs >= i.videoTimeMs &&
        timeMs <= i.videoTimeMs + 5000,
    )
    .sort((a, b) => b.videoTimeMs - a.videoTimeMs)[0];
}
function CameraMonitor({ camera }: { camera: Camera }) {
  const [timeMs, setTimeMs] = useState<number | null>(null);
  const detections = useCameraIncidents(camera.id);
  const incident = matchingDetection(
    detections.data?.items || [],
    camera,
    timeMs,
  );
  const detail = useIncident(incident?.id || null);
  return (
    <div className="monitoring-grid">
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>
              <Video size={18} />
              {camera.name}
            </h2>
            <p>
              {camera.zone} · Camera-session {camera.sessionId || "unavailable"}
            </p>
          </div>
          <Badge value={camera.status} />
        </div>
        <VideoPlayer
          key={camera.id}
          camera={camera}
          onTimeChange={(ms) =>
            setTimeMs(ms === null ? null : Math.floor(ms / 250) * 250)
          }
        />
        <div className="overlay-legend">
          <span>
            <i className="legend-line mint" />
            Upright
          </span>
          <span>
            <i className="legend-line coral" />
            Fall detected
          </span>
          <span>
            <ScanLine size={15} />
            Keypoints ≥ 50% confidence
          </span>
        </div>
      </section>
      <aside className="panel detection-panel">
        <div className="panel-heading">
          <div>
            <h2>
              <ScanLine size={18} className="mint" />
              AI Detection
            </h2>
            <p>Matched to this recording’s playback</p>
          </div>
        </div>
        {detections.error ? (
          <ErrorState
            error={detections.error}
            retry={() => void detections.refetch()}
          />
        ) : !incident ? (
          <div className="empty detection-wait">
            <Crosshair size={40} strokeWidth={1} />
            <h3>Waiting for a detection</h3>
            <p>
              {camera.videoUrl
                ? "Play or seek to a detected event to inspect it here."
                : "Configure playable media to synchronize incident detections."}
            </p>
            <small>Events are shown for 5 seconds after detection.</small>
          </div>
        ) : (
          <div className="detail-body">
            <div className="detail-badges">
              <Badge value={incident.severity} />
              <Badge value={incident.status} />
            </div>
            <h3>{human(incident.type)} detected</h3>
            <p className="muted">{incident.id}</p>
            <dl className="detail-facts">
              <div>
                <dt>Location</dt>
                <dd>{incident.zone}</dd>
              </div>
              <div>
                <dt>Track ID</dt>
                <dd>#{incident.trackId}</dd>
              </div>
              <div>
                <dt>Posture</dt>
                <dd>
                  {incident.type === "FALL" ? "Fallen at detection" : "Unknown"}
                </dd>
              </div>
              <div>
                <dt>Detection score</dt>
                <dd>
                  {incident.confidence === null
                    ? "Not available"
                    : `${Math.round(incident.confidence * 100)}%`}
                </dd>
              </div>
              <div>
                <dt>Detected</dt>
                <dd>{timestamp(incident.detectedAt)}</dd>
              </div>
            </dl>
            <h4>Event timeline</h4>
            {detail.data ? (
              <Timeline events={detail.data.events} />
            ) : detail.error ? (
              <ErrorState
                error={detail.error}
                retry={() => void detail.refetch()}
              />
            ) : (
              <Loading label="Loading timeline…" />
            )}
            <Link
              className="button primary full-width"
              href={`/incidents?incidentId=${encodeURIComponent(incident.id)}`}
            >
              Review Incident
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}
export function Monitoring() {
  const cameras = useCameras();
  const { params, setParams } = useUrlState();
  const selected =
    cameras.data?.items.find((c) => c.id === params.get("cameraId")) ||
    (params.has("cameraId") ? undefined : cameras.data?.items[0]);
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">CAMERA INTELLIGENCE</p>
          <h1>Live Monitoring</h1>
          <p>
            Inspect the feed. Understand the moment. Respond with confidence.
          </p>
        </div>
        <span className="heading-chip">
          <ScanLine size={15} />
          Video-synchronized analysis
        </span>
      </div>
      {cameras.isPending ? (
        <Loading />
      ) : cameras.error ? (
        <ErrorState
          error={cameras.error}
          retry={() => void cameras.refetch()}
        />
      ) : (
        <>
          {selected ? (
            <CameraMonitor
              key={`${selected.id}:${selected.sessionId}:${selected.status}:${selected.videoUrl}`}
              camera={selected}
            />
          ) : (
            <div className="panel empty">
              {params.has("cameraId")
                ? "Selected camera not found. Choose another camera."
                : "No cameras configured."}
            </div>
          )}
          <section className="panel monitoring-cameras">
            <div className="panel-heading">
              <h2>Camera network</h2>
              <span className="muted">
                {cameras.data.items.length} cameras configured
              </span>
            </div>
            <CameraStrip
              cameras={cameras.data.items}
              selectedId={selected?.id}
              onSelect={(id) => setParams({ cameraId: id })}
            />
          </section>
        </>
      )}
    </>
  );
}
