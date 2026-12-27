"use client";

import { useEffect, useRef } from "react";

/**
 * Razor-thin editorial scroll progress rail pinned along the top viewport edge.
 * Updates `transform: scaleX(...)` directly inside rAF for 60fps with zero React re-renders.
 */
export function ScrollProgressRail() {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const doc = document.documentElement;
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, window.scrollY / scrollable));
      bar.style.transform = `scaleX(${progress.toFixed(4)})`;
    };

    const schedule = () => {
      if (reduced) {
        update();
        return;
      }
      if (!rafId) {
        rafId = requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 inset-x-0 z-40 h-[2.5px] pointer-events-none bg-transparent"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-gradient-to-r from-hero-ink via-hero-accent to-hero-active will-change-transform"
        style={{ transform: "scaleX(0)" }}
      />
    </div>
  );
}
