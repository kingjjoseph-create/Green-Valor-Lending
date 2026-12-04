/**
 * Locally hosted videos. Like photos, each must be licensed for commercial
 * use and recorded in docs/IMAGE_LICENSES.md. Decorative background video is
 * muted, has no audio track, and is hidden from assistive technology.
 */
export const homeHeroVideo = {
  /**
   * Re-encoded from the 1080p file Green Valor supplied on 2026-12-04 (about 39 s, 30 fps,
   * H.264, no audio). Listed in order: the browser plays the first whose media query matches.
   */
  sources: [
    { src: "/videos/home-hero-1080.mp4", media: "(min-width: 768px)", width: 1920, height: 1080 },
    { src: "/videos/home-hero-720.mp4", media: undefined, width: 1280, height: 720 },
  ],
  /** First frame, 1280 px WebP. */
  poster: "/videos/home-hero-poster.webp",
  width: 1920,
  height: 1080,
} as const;
