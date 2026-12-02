"use client";
import { Video, VideoOff } from "lucide-react";
import type { Camera } from "@/lib/api/schemas";
import { MediaImage } from "@/components/media-image";
export function CameraStrip({
  cameras,
  selectedId,
  onSelect,
}: {
  cameras: Camera[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="camera-strip">
      {cameras.map((camera, index) => (
        <button
          key={camera.id}
          className={`camera-tile ${selectedId === camera.id ? "selected" : ""}`}
          onClick={() => onSelect(camera.id)}
          aria-pressed={selectedId === camera.id}
        >
          <div className="camera-thumbnail">
            {camera.posterUrl ? (
              <MediaImage
                key={camera.posterUrl}
                src={camera.posterUrl}
                alt={`${camera.name} camera poster`}
              />
            ) : camera.status === "OFFLINE" ? (
              <VideoOff size={27} strokeWidth={1} />
            ) : (
              <Video size={27} strokeWidth={1} />
            )}
            <span className="camera-number">
              CAM {String(index + 1).padStart(2, "0")}
            </span>
            <span
              className={`camera-health ${camera.status === "OFFLINE" ? "offline" : ""}`}
            >
              {camera.status === "ONLINE" ? "Online" : "Offline"}
            </span>
          </div>
          <div className="camera-caption">
            <strong>{camera.name}</strong>
            <small>{camera.zone}</small>
          </div>
        </button>
      ))}
    </div>
  );
}
