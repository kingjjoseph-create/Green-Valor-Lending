"use client";

import * as React from "react";
import { preload } from "react-dom";

import { homeHeroVideo } from "@/content/videos";

/**
 * Decorative, muted, looping hero video.
 * - Plays only when the visitor has not asked for reduced motion and is not on Data Saver;
 *   otherwise the poster frame stays still.
 * - Pauses while scrolled out of view.
 * - No on-page Pause/Play control, at the business's request (2026-12-04). This does not
 *   meet WCAG 2.2.2 (Pause, Stop, Hide) for moving content longer than 5 seconds; the
 *   reduced-motion fallback above is the only way to stop it. Recorded in COMPLIANCE_REVIEW.md.
 */
export function HeroVideo() {
  // The poster is the hero's LCP element: fetch it early.
  preload(homeHeroVideo.poster, { as: "image", fetchPriority: "high" });
  const ref = React.useRef<HTMLVideoElement>(null);

  React.useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (reduce || saveData) return;
    const tryPlay = () => {
      video.play().catch(() => {
        // Autoplay refused (e.g. low-power mode): the poster frame stays visible.
      });
    };
    if (typeof IntersectionObserver === "undefined") {
      tryPlay();
      return;
    }
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) tryPlay();
      else video.pause();
    });
    io.observe(video);
    return () => io.disconnect();
  }, []);

  return (
    <video
      ref={ref}
      className="pointer-events-none absolute inset-0 -z-20 size-full object-cover"
      poster={homeHeroVideo.poster}
      width={homeHeroVideo.width}
      height={homeHeroVideo.height}
      muted
      loop
      playsInline
      preload="metadata"
      disablePictureInPicture
      disableRemotePlayback
      controlsList="nodownload nofullscreen noremoteplayback"
      aria-hidden="true"
      tabIndex={-1}
      data-testid="home-hero-video"
    >
      <source src={homeHeroVideo.src} type="video/mp4" />
    </video>
  );
}
