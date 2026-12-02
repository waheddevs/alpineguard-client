"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { api, incidentFeed, MOCK_MODE } from "./client";
import { MOCK_STORAGE_KEY } from "./mock";
export function useCameras() {
  return useQuery({
    queryKey: ["cameras"],
    queryFn: ({ signal }) => api.cameras(signal),
    refetchInterval: 30000,
  });
}
export function useSummary() {
  return useQuery({
    queryKey: ["summary"],
    queryFn: ({ signal }) => api.summary(signal),
  });
}
export function useIncidents(params: URLSearchParams) {
  return useQuery({
    queryKey: ["incidents", params.toString()],
    queryFn: ({ signal }) => api.incidents(params, signal),
  });
}
export function useCameraIncidents(cameraId: string) {
  return useQuery({
    queryKey: ["incidents", "camera-feed", cameraId],
    queryFn: ({ signal }) =>
      incidentFeed(new URLSearchParams({ cameraId }), signal),
  });
}
export function useActiveIncidents() {
  return useQuery({
    queryKey: ["incidents", "active-feed"],
    queryFn: async ({ signal }) => {
      const results = await Promise.all(
        ["OPEN", "IN_PROGRESS"].map((status) =>
          incidentFeed(new URLSearchParams({ status }), signal),
        ),
      );
      return { items: results.flatMap((r) => r.items) };
    },
  });
}
export function useIncident(id: string | null) {
  return useQuery({
    queryKey: ["incident", id],
    queryFn: ({ signal }) => api.incident(id!, signal),
    enabled: Boolean(id),
  });
}
export function useUrlState() {
  const params = useSearchParams(),
    pathname = usePathname();
  return {
    params,
    setParams: (patch: Record<string, string | null>, replace = false) => {
      // Next integrates native history with useSearchParams. Read the live URL so
      // rapid successive filters compose without racing asynchronous navigation.
      const next = new URLSearchParams(window.location.search);
      Object.entries(patch).forEach(([k, v]) => {
        if (v) next.set(k, v);
        else next.delete(k);
      });
      window.history[replace ? "replaceState" : "pushState"](
        null,
        "",
        `${pathname}${next.size ? `?${next}` : ""}`,
      );
    },
  };
}
export function useIncidentEvents() {
  const client = useQueryClient();
  const [connection, setConnection] = useState(
    MOCK_MODE ? "Demo connected" : "Connecting",
  );
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    let stopped = false,
      failures = 0,
      poll: ReturnType<typeof setTimeout> | undefined;
    const refresh = () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["incidents"] }),
        client.invalidateQueries({ queryKey: ["incident"] }),
        client.invalidateQueries({ queryKey: ["summary"] }),
        client.invalidateQueries({ queryKey: ["cameras"] }),
      ]);
    const changed = (id?: string) => {
      setAnnouncement(
        `Incident ${id || "data"} updated. Review the incident center.`,
      );
      void refresh();
    };
    if (MOCK_MODE) {
      const local = (event: Event) =>
        changed(
          (event as CustomEvent<{ incidentId: string }>).detail.incidentId,
        );
      const storage = (event: StorageEvent) => {
        if (event.key === MOCK_STORAGE_KEY) {
          changed();
          void client.invalidateQueries({ queryKey: ["me"] });
        }
      };
      window.addEventListener("mock:incident.changed", local);
      window.addEventListener("storage", storage);
      return () => {
        window.removeEventListener("mock:incident.changed", local);
        window.removeEventListener("storage", storage);
      };
    }
    const schedulePoll = () => {
      if (stopped || poll) return;
      poll = setTimeout(
        async () => {
          poll = undefined;
          await refresh();
          failures++;
          schedulePoll();
        },
        Math.min(30000, 2000 * 2 ** Math.min(failures, 4)),
      );
    };
    const source = new EventSource("/api/v1/events", { withCredentials: true });
    source.onopen = () => {
      failures = 0;
      clearTimeout(poll);
      poll = undefined;
      setConnection("Connected");
      void refresh();
    };
    source.onerror = () => {
      setConnection("Reconnecting · polling");
      schedulePoll();
    };
    source.addEventListener("incident.changed", (event) => {
      try {
        const body = JSON.parse((event as MessageEvent<string>).data);
        if (typeof body.incidentId === "string") changed(body.incidentId);
      } catch {
        /* Ignore malformed events; polling/reconnect reconciles server state. */
      }
    });
    const online = () => {
      void refresh();
    };
    const offline = () => {
      setConnection("Offline · retrying");
      schedulePoll();
    };
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      stopped = true;
      clearTimeout(poll);
      source.close();
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, [client]);
  return { connection, announcement };
}
