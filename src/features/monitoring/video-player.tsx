"use client";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Expand, Pause, Play, ScanLine, Volume2, VolumeX } from "lucide-react";
import { api } from "@/lib/api/client";
import type { Camera, PoseFrame } from "@/lib/api/schemas";
import { MediaUnavailable, SourceLabel } from "@/components/ui";
import { closestFrame, containRect, drawPose } from "./pose";

type AudioVideo = HTMLVideoElement & {
  audioTracks?: { length: number };
  mozHasAudio?: boolean;
  webkitAudioDecodedByteCount?: number;
};
const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;
export function VideoPlayer({
  camera,
  onTimeChange,
}: {
  camera: Camera;
  onTimeChange?: (ms: number | null) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null),
    canvasRef = useRef<HTMLCanvasElement>(null),
    stageRef = useRef<HTMLDivElement>(null),
    playerRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient(),
    callbackRef = useRef(onTimeChange);
  const [playing, setPlaying] = useState(false),
    [time, setTime] = useState(0),
    [length, setLength] = useState(0),
    [dimensions, setDimensions] = useState(""),
    [overlay, setOverlay] = useState(true),
    [muted, setMuted] = useState(true),
    [hasAudio, setHasAudio] = useState(false),
    [error, setError] = useState(""),
    [poseStatus, setPoseStatus] = useState("Waiting for media"),
    [controlError, setControlError] = useState("");
  useEffect(() => {
    callbackRef.current = onTimeChange;
  }, [onTimeChange]);
  useEffect(() => {
    const video = videoRef.current,
      canvas = canvasRef.current,
      stage = stageRef.current;
    if (
      !video ||
      !canvas ||
      !stage ||
      !camera.sessionId ||
      !camera.videoUrl ||
      camera.status !== "ONLINE" ||
      error
    )
      return;
    const context = canvas.getContext("2d");
    if (!context) return;
    let disposed = false,
      generation = 0,
      frames: PoseFrame[] = [],
      activeWindow = -1,
      loadingWindow = -1,
      failedAt = 0,
      handle = 0,
      useVideoCallback = false,
      lastStatus = "";
    const sessionId = camera.sessionId;
    function status(message: string) {
      if (!disposed && message !== lastStatus) {
        lastStatus = message;
        setPoseStatus(message);
      }
    }
    function clear() {
      frames = [];
      context!.clearRect(0, 0, canvas!.width, canvas!.height);
      canvas!.dataset.frameTime = "";
    }
    function resize() {
      const rect = containRect(
        stage!.clientWidth,
        stage!.clientHeight,
        video!.videoWidth,
        video!.videoHeight,
      );
      canvas!.width = video!.videoWidth;
      canvas!.height = video!.videoHeight;
      Object.assign(canvas!.style, {
        left: `${rect.x}px`,
        top: `${rect.y}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      });
    }
    async function loadWindow(ms: number) {
      const start = Math.floor(ms / 10000) * 10000;
      if (
        start === activeWindow ||
        start === loadingWindow ||
        Date.now() - failedAt < 3000 ||
        video!.seeking
      )
        return;
      loadingWindow = start;
      const epoch = generation;
      status("Loading pose data");
      // Retain only nearby windows for this session; each request consumes an abort signal.
      queryClient
        .getQueryCache()
        .findAll({ queryKey: ["pose", sessionId] })
        .forEach((q) => {
          if (
            typeof q.queryKey[2] === "number" &&
            Math.abs(q.queryKey[2] - start) > 10000
          )
            queryClient.removeQueries({ queryKey: q.queryKey, exact: true });
        });
      try {
        const result = await queryClient.fetchQuery({
          queryKey: ["pose", sessionId, start],
          queryFn: ({ signal }) =>
            api.pose(
              sessionId,
              Math.max(0, start - 250),
              start + 10250,
              signal,
            ),
          staleTime: 60000,
          gcTime: 60000,
          retry: false,
        });
        if (disposed || epoch !== generation) return;
        frames = result.frames;
        activeWindow = start;
        loadingWindow = -1;
        failedAt = 0;
        render();
      } catch {
        if (!disposed && epoch === generation) {
          clear();
          loadingWindow = -1;
          failedAt = Date.now();
          status("Pose data unavailable · retrying");
        }
      }
    }
    function render() {
      if (disposed) return;
      if (!overlay || video!.seeking || video!.readyState < 2) {
        context!.clearRect(0, 0, canvas!.width, canvas!.height);
        canvas!.dataset.frameTime = "";
        return;
      }
      const ms = video!.currentTime * 1000;
      void loadWindow(ms);
      const frame = closestFrame(frames, ms);
      drawPose(context!, frame, canvas!.width, canvas!.height);
      canvas!.dataset.frameTime = frame ? String(frame.tMs) : "";
      if (loadingWindow < 0 && !failedAt)
        status(frame ? "Pose synchronized" : "No pose within 250 ms");
    }
    const hasRVFC = typeof video.requestVideoFrameCallback === "function";
    function loop() {
      render();
      if (disposed) return;
      if (hasRVFC && !video!.paused) {
        useVideoCallback = true;
        handle = video!.requestVideoFrameCallback(loop);
      } else {
        useVideoCallback = false;
        handle = requestAnimationFrame(loop);
      }
    }
    const seeking = () => {
      generation++;
      activeWindow = -1;
      loadingWindow = -1;
      failedAt = 0;
      clear();
      status("Seeking · overlay cleared");
      callbackRef.current?.(null);
      void queryClient.cancelQueries({ queryKey: ["pose", sessionId] });
    };
    const seeked = () => {
      resize();
      render();
      callbackRef.current?.(Math.round(video.currentTime * 1000));
    };
    const metadata = () => {
      resize();
      render();
    };
    const observer = new ResizeObserver(() => {
      resize();
      render();
    });
    observer.observe(stage);
    video.addEventListener("seeking", seeking);
    video.addEventListener("seeked", seeked);
    video.addEventListener("loadedmetadata", metadata);
    resize();
    loop();
    return () => {
      disposed = true;
      generation++;
      if (useVideoCallback) video.cancelVideoFrameCallback(handle);
      else cancelAnimationFrame(handle);
      observer.disconnect();
      video.removeEventListener("seeking", seeking);
      video.removeEventListener("seeked", seeked);
      video.removeEventListener("loadedmetadata", metadata);
      clear();
      void queryClient.cancelQueries({ queryKey: ["pose", sessionId] });
    };
  }, [
    camera.sessionId,
    camera.videoUrl,
    camera.status,
    overlay,
    queryClient,
    error,
  ]);
  async function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    setControlError("");
    if (video.paused) {
      try {
        await video.play();
      } catch {
        setControlError("Playback was blocked. Press play to try again.");
      }
    } else video.pause();
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await playerRef.current?.requestFullscreen();
    } catch {
      setControlError("Fullscreen is unavailable in this browser.");
    }
  }
  const available = camera.status === "ONLINE" && !!camera.videoUrl && !error;
  return (
    <div className="video-player" ref={playerRef} data-testid="video-player">
      <div className="video-topline">
        <SourceLabel mode={camera.sourceMode} />
        <span>
          {camera.name} <span className="muted">/ {camera.id}</span>
        </span>
        <span className="video-mode">
          {available ? "RECORDED VIDEO" : "NO SIGNAL"}
        </span>
      </div>
      <div className="video-stage" ref={stageRef}>
        {available ? (
          <>
            <video
              ref={videoRef}
              src={camera.videoUrl!}
              poster={camera.posterUrl || undefined}
              playsInline
              preload="metadata"
              muted={muted}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                setDimensions(`${v.videoWidth} × ${v.videoHeight}`);
                setLength(Number.isFinite(v.duration) ? v.duration : 0);
              }}
              onTimeUpdate={(e) => {
                const v = e.currentTarget as AudioVideo;
                setTime(v.currentTime);
                setHasAudio(
                  Boolean(
                    v.audioTracks?.length ||
                    v.mozHasAudio ||
                    v.webkitAudioDecodedByteCount,
                  ),
                );
                if (!v.seeking)
                  callbackRef.current?.(Math.round(v.currentTime * 1000));
              }}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
              onError={() => {
                setError("The configured video could not be loaded.");
                callbackRef.current?.(null);
              }}
            />
            <canvas
              ref={canvasRef}
              className="pose-canvas"
              aria-label="Pose overlay, synchronized to video"
              data-testid="pose-overlay"
            />
            {!playing && (
              <button
                className="play-overlay"
                aria-label="Play recording"
                onClick={togglePlay}
              >
                <Play size={30} />
              </button>
            )}
          </>
        ) : (
          <MediaUnavailable offline={camera.status === "OFFLINE"} />
        )}
      </div>
      <div className="video-controls">
        <button
          className="icon-button"
          aria-label={playing ? "Pause video" : "Play video"}
          disabled={!available}
          onClick={togglePlay}
        >
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <span className="timecode">
          {clock(time)} <span className="muted">/ {clock(length)}</span>
        </span>
        <input
          className="seek"
          type="range"
          min="0"
          max={length || 1}
          step="0.1"
          value={time}
          disabled={!available || !length}
          aria-label="Seek video"
          onChange={(e) => {
            if (videoRef.current)
              videoRef.current.currentTime = Number(e.target.value);
            setTime(Number(e.target.value));
          }}
        />
        <select
          aria-label="Playback speed"
          defaultValue="1"
          disabled={!available}
          onChange={(e) => {
            if (videoRef.current)
              videoRef.current.playbackRate = Number(e.target.value);
          }}
        >
          <option value="0.5">0.5×</option>
          <option value="1">1×</option>
          <option value="1.5">1.5×</option>
          <option value="2">2×</option>
        </select>
        <button
          className="icon-button"
          aria-label={
            hasAudio
              ? muted
                ? "Unmute video"
                : "Mute video"
              : "No audio detected"
          }
          disabled={!available || !hasAudio}
          title={hasAudio ? "Toggle audio" : "No audio detected"}
          onClick={() => setMuted(!muted)}
        >
          {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>
        <button
          className={`icon-button ${overlay ? "selected" : ""}`}
          aria-label="Pose overlay"
          aria-pressed={overlay}
          disabled={!available}
          onClick={() => setOverlay(!overlay)}
        >
          <ScanLine size={18} />
        </button>
        <button
          className="icon-button"
          aria-label="Toggle fullscreen"
          disabled={!available}
          onClick={fullscreen}
        >
          <Expand size={17} />
        </button>
      </div>
      <div className="video-meta">
        <span>
          {dimensions || "Dimensions unavailable"}
          {camera.sourceFps !== null && ` · Source ${camera.sourceFps} FPS`}
          {camera.analysisFps !== null &&
            ` · Analysis ${camera.analysisFps} FPS`}
        </span>
        <span>
          {available
            ? overlay
              ? poseStatus
              : "Pose overlay off"
            : "Awaiting media"}
        </span>
      </div>
      {(error || controlError) && (
        <p className="inline-error" role="alert">
          {error || controlError}
        </p>
      )}
    </div>
  );
}
