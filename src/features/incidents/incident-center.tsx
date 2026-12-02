"use client";
import {
  Download,
  Filter,
  Inbox,
  RefreshCw,
  TriangleAlert,
  Clock3,
  CircleCheck,
} from "lucide-react";
import { useState } from "react";
import {
  useCameras,
  useIncidents,
  useSummary,
  useUrlState,
} from "@/lib/api/hooks";
import { incidentParams } from "@/lib/api/filters";
import { api } from "@/lib/api/client";
import { Badge, ErrorState, human, Loading, timestamp } from "@/components/ui";
import { IncidentDetailPanel } from "./incident-detail";
export function IncidentCenter() {
  const { params, setParams } = useUrlState(),
    query = incidentParams(new URLSearchParams(params)),
    incidents = useIncidents(query),
    summary = useSummary(),
    cameras = useCameras();
  const [exporting, setExporting] = useState(false),
    [exportError, setExportError] = useState("");
  const selected = params.get("incidentId"),
    page = Number(query.get("page")),
    count = incidents.data?.total ?? 0;
  const update = (key: string, value: string) =>
    setParams({ [key]: value || null, page: null });
  const invalidDates = Boolean(
    params.get("from") &&
    params.get("to") &&
    params.get("from")! >= params.get("to")!,
  );
  async function exportCsv() {
    setExporting(true);
    setExportError("");
    try {
      const csv = await api.export(
        incidentParams(new URLSearchParams(params), false),
      );
      const href = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = href;
      link.download = "alpine-guard-incidents.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (e) {
      setExportError((e as Error).message);
    } finally {
      setExporting(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">INCIDENT OPERATIONS</p>
          <h1>Incident Center</h1>
          <p>
            From first detection to resolution. Keep every response in view.
          </p>
        </div>
        <button
          className="button secondary"
          disabled={exporting || invalidDates}
          onClick={exportCsv}
        >
          <Download size={16} />
          {exporting ? "Exporting…" : "Export CSV"}
        </button>
      </div>
      {exportError && (
        <p className="form-error" role="alert">
          {exportError}
        </p>
      )}
      <div className="incident-counts">
        {[
          {
            key: "open",
            label: "Open incidents",
            status: "OPEN",
            icon: TriangleAlert,
            color: "coral",
          },
          {
            key: "inProgress",
            label: "In progress",
            status: "IN_PROGRESS",
            icon: Clock3,
            color: "amber",
          },
          {
            key: "resolved",
            label: "Resolved",
            status: "RESOLVED",
            icon: CircleCheck,
            color: "mint",
          },
        ].map(({ key, label, status, icon: Icon, color }) => (
          <button
            className={`count-card ${params.get("status") === status ? "active" : ""}`}
            key={key}
            onClick={() =>
              update("status", params.get("status") === status ? "" : status)
            }
          >
            <span className={`count-icon ${color}`}>
              <Icon size={22} />
            </span>
            <div>
              <strong>
                {summary.data?.counts[
                  key as keyof typeof summary.data.counts
                ] ?? "—"}
              </strong>
              <span>{label}</span>
            </div>
          </button>
        ))}
      </div>
      <p className="counts-caption">
        Resort-wide counts · all cameras and dates · independent of table
        filters
      </p>
      {summary.error && (
        <ErrorState
          error={summary.error}
          retry={() => void summary.refetch()}
        />
      )}
      <div className={`incident-grid ${selected ? "with-detail" : ""}`}>
        <section className="panel incident-table-panel">
          <div className="panel-heading">
            <h2>
              <Filter size={17} />
              Incident log
            </h2>
            <button
              className="icon-button"
              aria-label="Refresh incidents"
              onClick={() => {
                void incidents.refetch();
                void summary.refetch();
              }}
            >
              <RefreshCw size={16} />
            </button>
          </div>
          <div className="filters">
            <label>
              Status
              <select
                value={params.get("status") || ""}
                onChange={(e) => update("status", e.target.value)}
              >
                <option value="">All statuses</option>
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In progress</option>
                <option value="RESOLVED">Resolved</option>
              </select>
            </label>
            <label>
              Severity
              <select
                value={params.get("severity") || ""}
                onChange={(e) => update("severity", e.target.value)}
              >
                <option value="">All severities</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
              </select>
            </label>
            <label>
              Type
              <select
                value={params.get("type") || ""}
                onChange={(e) => update("type", e.target.value)}
              >
                <option value="">All types</option>
                <option value="FALL">Fall</option>
                <option value="PROLONGED_INACTIVITY">
                  Prolonged inactivity
                </option>
              </select>
            </label>
            <label>
              Camera
              <select
                value={params.get("cameraId") || ""}
                onChange={(e) => update("cameraId", e.target.value)}
              >
                <option value="">All cameras</option>
                {cameras.data?.items.map((camera) => (
                  <option key={camera.id} value={camera.id}>
                    {camera.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              From date (UTC, inclusive)
              <input
                type="date"
                value={params.get("from")?.slice(0, 10) || ""}
                onChange={(e) =>
                  update(
                    "from",
                    e.target.value ? `${e.target.value}T00:00:00.000Z` : "",
                  )
                }
              />
            </label>
            <label>
              To date (UTC, exclusive)
              <input
                type="date"
                value={params.get("to")?.slice(0, 10) || ""}
                onChange={(e) =>
                  update(
                    "to",
                    e.target.value ? `${e.target.value}T00:00:00.000Z` : "",
                  )
                }
              />
            </label>
            <button
              className="text-link clear-filters"
              onClick={() =>
                setParams({
                  status: null,
                  severity: null,
                  type: null,
                  cameraId: null,
                  from: null,
                  to: null,
                  page: null,
                })
              }
            >
              Clear filters
            </button>
          </div>
          {invalidDates && (
            <p className="inline-error" role="alert">
              The exclusive end date must be after the start date.
            </p>
          )}
          {cameras.error && (
            <p className="inline-error" role="alert">
              Camera filter could not load: {cameras.error.message}
            </p>
          )}
          {incidents.isPending ? (
            <Loading label="Loading incidents…" />
          ) : incidents.error ? (
            <ErrorState
              error={incidents.error}
              retry={() => void incidents.refetch()}
            />
          ) : !incidents.data.items.length ? (
            <div className="empty">
              <Inbox size={32} strokeWidth={1} />
              <h3>No incidents found</h3>
              <p>Try another date range or clear the filters.</p>
              {page > 1 && (
                <button
                  className="button secondary"
                  onClick={() => setParams({ page: null })}
                >
                  Return to first page
                </button>
              )}
            </div>
          ) : (
            <div
              className="table-scroll"
              tabIndex={0}
              aria-label="Incident table, horizontally scrollable"
            >
              <table>
                <thead>
                  <tr>
                    <th>Incident / detected</th>
                    <th>Camera / track</th>
                    <th>Severity</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Review</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {incidents.data.items.map((incident) => (
                    <tr
                      key={incident.id}
                      className={selected === incident.id ? "selected" : ""}
                    >
                      <td>
                        <button
                          className="table-title"
                          onClick={() => setParams({ incidentId: incident.id })}
                        >
                          {human(incident.type)}
                        </button>
                        <small>
                          {incident.id} · {timestamp(incident.detectedAt)}
                        </small>
                      </td>
                      <td>
                        {incident.cameraName}
                        <small>
                          Track #{incident.trackId} · {incident.zone}
                        </small>
                      </td>
                      <td>
                        <Badge value={incident.severity} />
                      </td>
                      <td>
                        <Badge value={incident.status} />
                      </td>
                      <td>
                        <button
                          className="text-link"
                          aria-label={`Review ${incident.id}`}
                          onClick={() => setParams({ incidentId: incident.id })}
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="pagination">
            <span>
              {count
                ? `${(page - 1) * 20 + 1}–${Math.min(page * 20, count)} of ${count}`
                : "0"}{" "}
              matching incidents
            </span>
            <div>
              <button
                className="button secondary small"
                disabled={page <= 1}
                onClick={() => setParams({ page: String(page - 1) })}
              >
                Previous
              </button>
              <span>Page {page}</span>
              <button
                className="button secondary small"
                disabled={page * 20 >= count}
                onClick={() => setParams({ page: String(page + 1) })}
              >
                Next
              </button>
            </div>
          </div>
        </section>
        {selected && (
          <IncidentDetailPanel
            key={selected}
            id={selected}
            onClose={() => setParams({ incidentId: null })}
          />
        )}
      </div>
    </>
  );
}
