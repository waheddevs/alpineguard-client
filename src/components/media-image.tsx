"use client";
import Image from "next/image";
import { useState } from "react";
export function MediaImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return (
      <div
        className="image-fallback"
        role="img"
        aria-label={`${alt}: image unavailable`}
      >
        Image unavailable
      </div>
    );
  // Preserve authenticated same-origin media URLs; do not send them through an optimizer.
  return (
    <Image
      src={src}
      alt={alt}
      width={1280}
      height={720}
      unoptimized
      onError={() => setFailed(true)}
    />
  );
}
