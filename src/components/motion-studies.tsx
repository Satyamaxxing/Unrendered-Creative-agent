"use client";

import { useEffect, useRef, useState } from "react";
import { RevealOnScroll } from "./ui/reveal-on-scroll";
import styles from "./motion-studies.module.css";

const references = [
  {
    id: "shore",
    title: "Sea breeze",
    category: "Lifestyle",
    description: "A woman brushes windblown hair away from her face by the sea.",
  },
  {
    id: "portrait",
    title: "In conversation",
    category: "Portrait",
    description: "A man smiles and gestures as he speaks to the camera.",
  },
  {
    id: "serum",
    title: "Skin ritual",
    category: "Beauty",
    description: "A woman massages serum into her cheek and smiles.",
  },
  {
    id: "coffee",
    title: "Pour over",
    category: "Craft",
    description: "A barista moves a red coffee dripper over a glass.",
  },
];

function MotionCard({ clip }: { clip: (typeof references)[number] }) {
  const video = useRef<HTMLVideoElement>(null);
  const pausedByUser = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const poster = `/motion/${clip.id}.webp`;

  useEffect(() => {
    const player = video.current!;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    function sync() {
      if (!visible || document.hidden || preference.matches || pausedByUser.current) {
        player.pause();
      } else {
        play(player);
      }
    }
    const observer = new IntersectionObserver((entries) => {
      visible = entries.at(-1)?.isIntersecting ?? false;
      sync();
    });
    observer.observe(player);
    preference.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      preference.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      player.pause();
    };
  }, []);

  function play(player: HTMLVideoElement) {
    setFailed(false);
    player.play().catch((error: DOMException) => {
      // Browsers may require a gesture before allowing muted playback.
      if (error.name !== "AbortError" && error.name !== "NotAllowedError") setFailed(true);
    });
  }

  return (
    <figure className={styles.card} style={{ backgroundImage: `url(${poster})` }}>
      <video
        ref={video}
        src={`/motion/${clip.id}.mp4`}
        poster={poster}
        width={540}
        height={960}
        preload="none"
        loop
        muted
        playsInline
        aria-hidden="true"
        className={playing ? "opacity-100" : "opacity-0"}
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button
        type="button"
        aria-label={`${playing ? "Pause" : "Play"} ${clip.title}`}
        aria-describedby={`description-${clip.id}`}
        className={styles.control}
        onClick={() => {
          const player = video.current!;
          pausedByUser.current = !player.paused;
          if (player.paused) play(player);
          else player.pause();
        }}
      >
        <span aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <path d={playing ? "M3 2h4v12H3zM9 2h4v12H9z" : "M4 1 15 8 4 15Z"} />
          </svg>
        </span>
      </button>
      <figcaption className={styles.caption}>
        <span className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.12em]">
          {clip.category}
        </span>
        <h3 className="font-display">{clip.title}</h3>
        <span id={`description-${clip.id}`} className="sr-only">{clip.description}</span>
        {failed && <span role="status">Playback unavailable. Try again.</span>}
      </figcaption>
    </figure>
  );
}

export function MotionStudies() {
  return (
    <section
      id="motion"
      aria-labelledby="motion-heading"
      className={`${styles.section} w-full md:w-[86%] lg:w-[78%] max-w-[1440px] mx-auto px-5 md:px-0 landing-rule border-t border-hero-border text-hero-ink`}
    >
      <RevealOnScroll className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-9 md:mb-12">
        <div>
          <h2 id="motion-heading" className="font-display text-[40px] sm:text-[48px] md:text-[56px] lg:text-[64px] text-balance leading-[1.1] tracking-[-0.025em] font-medium">
            Imagination in motion.
          </h2>
        </div>
      </RevealOnScroll>
      <div
        className="grid grid-cols-1 min-[320px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5"
      >
        {references.map((clip, index) => (
          <RevealOnScroll key={clip.id} delayMs={index * 65} durationMs={780}>
            <MotionCard clip={clip} />
          </RevealOnScroll>
        ))}
      </div>
    </section>
  );
}
