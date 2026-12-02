"use client";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CheckCheck,
  Clock3,
  ShieldCheck,
  Truck,
  Video,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useUser } from "@/components/shell";
import {
  Badge,
  duration,
  ErrorState,
  human,
  Loading,
  SourceLabel,
  timestamp,
} from "@/components/ui";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { useIncident } from "@/lib/api/hooks";
import type { Action, IncidentDetail } from "@/lib/api/schemas";
import { MediaImage } from "@/components/media-image";
export function Timeline({ events }: { events: IncidentDetail["events"] }) {
  return (
    <ol className="timeline">
      {[...events]
        .sort((a, b) => a.at.localeCompare(b.at))
        .map((event) => (
          <li key={event.id}>
            <span
              className={`timeline-marker ${event.type === "DETECTED" ? "coral" : "mint"}`}
            >
              {event.type === "DETECTED" ? (
                <Clock3 size={13} />
              ) : (
                <Check size={13} />
              )}
            </span>
            <div>
              <strong>
                {event.type === "PATROL_SIMULATED"
                  ? "Patrol dispatch simulated"
                  : human(event.type)}
              </strong>
              <time dateTime={event.at}>{timestamp(event.at)}</time>
              {event.actorName && <small>{event.actorName}</small>}
              {event.note && <p>{event.note}</p>}
            </div>
          </li>
        ))}
    </ol>
  );
}
function Elapsed({ incident }: { incident: IncidentDetail }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <>
      {duration(
        Math.max(
          0,
          ((incident.resolvedAt ? Date.parse(incident.resolvedAt) : now) -
            Date.parse(incident.detectedAt)) /
            1000,
        ),
      )}
      {incident.resolvedAt ? " to resolution" : " since detection"}
    </>
  );
}
export function actionDisabledReason(
  incident: IncidentDetail,
  action: Action,
  operator: boolean,
): string | null {
  if (!operator) return "Read-only viewer. Operator access is required.";
  if (action === "ACKNOWLEDGE")
    return incident.status === "OPEN"
      ? null
      : "Only open incidents can be acknowledged.";
  if (incident.status !== "IN_PROGRESS")
    return incident.status === "RESOLVED"
      ? "This incident is resolved."
      : "Acknowledge this incident first.";
  if (action === "DISPATCH_PATROL") {
    if (incident.sourceMode !== "DEMO")
      return "Patrol simulation is available only for demo incidents.";
    if (incident.events.some((e) => e.type === "PATROL_SIMULATED"))
      return "Patrol dispatch has already been simulated.";
  }
  return null;
}
function IncidentActions({ incident }: { incident: IncidentDetail }) {
  const user = useUser(),
    client = useQueryClient();
  const keys = useRef<Partial<Record<Action, string>>>({});
  const [confirm, setConfirm] = useState(false),
    [notice, setNotice] = useState("");
  const mutation = useMutation({
    mutationFn: ({ action, key }: { action: Action; key: string }) =>
      api.action(incident.id, action, key),
    retry: (count, error) =>
      count < 1 && (!(error instanceof ApiError) || error.status >= 500),
    onSuccess: (result, { action }) => {
      delete keys.current[action];
      client.setQueryData(["incident", incident.id], result);
      setNotice(
        action === "DISPATCH_PATROL"
          ? "Patrol dispatch simulated. No message was sent to a real patrol."
          : action === "ACKNOWLEDGE"
            ? "Incident acknowledged."
            : "Incident resolved.",
      );
      setConfirm(false);
    },
    onError: async (error, { action }) => {
      if (error instanceof ApiError && error.status === 409) {
        delete keys.current[action];
        await client.invalidateQueries({ queryKey: ["incident", incident.id] });
        setNotice(
          "Another update changed this incident. Its current state has been refreshed.",
        );
      }
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["incidents"] });
      void client.invalidateQueries({ queryKey: ["summary"] });
    },
  });
  const execute = (action: Action) => {
    if (
      actionDisabledReason(incident, action, user?.role === "OPERATOR") ||
      mutation.isPending
    )
      return;
    setNotice("");
    keys.current[action] ??= crypto.randomUUID();
    mutation.mutate({ action, key: keys.current[action]! });
  };
  return (
    <section className="incident-actions">
      <h4>Response actions</h4>
      {user?.role !== "OPERATOR" && (
        <p className="permission-note">
          <ShieldCheck size={15} />
          Read-only viewer · operator actions unavailable
        </p>
      )}
      {(
        [
          {
            action: "ACKNOWLEDGE",
            label: "Acknowledge incident",
            icon: CheckCheck,
          },
          {
            action: "DISPATCH_PATROL",
            label: "Simulate patrol dispatch",
            icon: Truck,
          },
          { action: "RESOLVE", label: "Resolve incident", icon: ShieldCheck },
        ] as const
      ).map(({ action, label, icon: Icon }) => {
        const reason = actionDisabledReason(
          incident,
          action,
          user?.role === "OPERATOR",
        );
        return (
          <div className="action-row" key={action}>
            <button
              className={`button full-width ${action === "ACKNOWLEDGE" ? "primary" : "secondary"}`}
              disabled={!!reason || mutation.isPending}
              aria-describedby={reason ? `reason-${action}` : undefined}
              onClick={() =>
                action === "DISPATCH_PATROL"
                  ? setConfirm(true)
                  : execute(action)
              }
            >
              <Icon size={16} />
              {mutation.isPending && mutation.variables.action === action
                ? "Updating…"
                : label}
            </button>
            {reason && <small id={`reason-${action}`}>{reason}</small>}
          </div>
        );
      })}
      {notice && (
        <p className="action-notice" role="status">
          {notice}
        </p>
      )}
      {mutation.error &&
        !(
          mutation.error instanceof ApiError && mutation.error.status === 409
        ) && (
          <p className="form-error" role="alert">
            {mutation.error.message} Retry the same action to safely continue.
          </p>
        )}
      <Dialog.Root open={confirm} onOpenChange={setConfirm}>
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay" />
          <Dialog.Content className="dialog-content">
            <Dialog.Title>Simulate patrol dispatch?</Dialog.Title>
            <Dialog.Description>
              This records a simulated dispatch on {incident.id}. No message
              will be sent to a real patrol, and no emergency service will be
              contacted.
            </Dialog.Description>
            <div className="dialog-actions">
              <Dialog.Close asChild>
                <button
                  className="button secondary"
                  disabled={mutation.isPending}
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                className="button primary"
                disabled={
                  mutation.isPending ||
                  !!actionDisabledReason(
                    incident,
                    "DISPATCH_PATROL",
                    user?.role === "OPERATOR",
                  )
                }
                onClick={() => execute("DISPATCH_PATROL")}
              >
                {mutation.isPending ? "Simulating…" : "Confirm simulation"}
              </button>
            </div>
            <Dialog.Close asChild>
              <button
                className="dialog-close icon-button"
                aria-label="Close confirmation"
              >
                <X size={18} />
              </button>
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
export function IncidentDetailPanel({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const detail = useIncident(id),
    incident = detail.data;
  return (
    <aside className="panel incident-detail" aria-label="Selected incident">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">INCIDENT DETAILS</p>
          <h2>{id}</h2>
        </div>
        <button
          className="icon-button"
          aria-label="Close incident details"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      {detail.isPending ? (
        <Loading label="Loading incident…" />
      ) : detail.error ? (
        <ErrorState error={detail.error} retry={() => void detail.refetch()} />
      ) : (
        incident && (
          <>
            <div className="snapshot">
              {incident.snapshotUrl ? (
                <MediaImage
                  key={incident.snapshotUrl}
                  src={incident.snapshotUrl}
                  alt={`Snapshot of ${human(incident.type)} on ${incident.cameraName}`}
                />
              ) : (
                <div>
                  <Video size={29} strokeWidth={1} />
                  <span>No snapshot provided</span>
                </div>
              )}
              <SourceLabel mode={incident.sourceMode} />
            </div>
            <div className="detail-body">
              <div className="detail-badges">
                <Badge value={incident.severity} />
                <Badge value={incident.status} />
              </div>
              <h3>{human(incident.type)}</h3>
              <p className="muted">
                {incident.cameraName} · {incident.zone}
              </p>
              <dl className="detail-facts">
                <div>
                  <dt>Track ID</dt>
                  <dd>#{incident.trackId}</dd>
                </div>
                <div>
                  <dt>Elapsed time</dt>
                  <dd>
                    <Elapsed incident={incident} />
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
                  <dt>Detected at</dt>
                  <dd>{timestamp(incident.detectedAt)}</dd>
                </div>
                <div>
                  <dt>Recording time</dt>
                  <dd>{(incident.videoTimeMs / 1000).toFixed(1)} seconds</dd>
                </div>
              </dl>
              <Link
                href={`/monitoring?cameraId=${encodeURIComponent(incident.cameraId)}`}
                className="text-link"
              >
                <Video size={15} />
                Open camera monitoring
              </Link>
              <h4 className="timeline-heading">Event timeline</h4>
              <Timeline events={incident.events} />
              <IncidentActions key={incident.id} incident={incident} />
            </div>
          </>
        )
      )}
    </aside>
  );
}
