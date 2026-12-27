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
  const hoverTimer = useRef<number | undefined>(undefined);
  const hovering = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const poster = `/motion/${clip.id}.webp`;

  useEffect(() => {
    const player = video.current!;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    function stop() {
      window.clearTimeout(hoverTimer.current);
      player.pause();
    }
    function checkVisibility() {
      if (document.hidden) stop();
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) stop();
    });
    observer.observe(player);
    preference.addEventListener("change", stop);
    document.addEventListener("visibilitychange", checkVisibility);
    return () => {
      stop();
      observer.disconnect();
      preference.removeEventListener("change", stop);
      document.removeEventListener("visibilitychange", checkVisibility);
    };
  }, []);

  function play() {
    const player = video.current!;
    setFailed(false);
    player.play().catch((error: DOMException) => {
      // Leaving a card while its first frame loads interrupts play().
      if (error.name !== "AbortError") setFailed(true);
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
        muted
        playsInline
        aria-hidden="true"
        className={playing ? "opacity-100" : "opacity-0"}
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <button
        type="button"
        aria-label={`${playing ? "Pause" : "Play"} ${clip.title}`}
        aria-describedby={`description-${clip.id}`}
        className={styles.control}
        onPointerEnter={(event) => {
          if (
            event.pointerType !== "mouse" ||
            !video.current?.paused ||
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ) return;
          // A quick click should start playback, not pause a just-started hover.
          hoverTimer.current = window.setTimeout(() => {
            hovering.current = true;
            play();
          }, 250);
        }}
        onPointerLeave={() => {
          window.clearTimeout(hoverTimer.current);
          if (hovering.current) video.current?.pause();
          hovering.current = false;
        }}
        onClick={() => {
          window.clearTimeout(hoverTimer.current);
          hovering.current = false;
          if (video.current?.paused) play();
          else video.current?.pause();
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
  const current = useRef<HTMLVideoElement | null>(null);
  return (
    <section
      id="motion"
      aria-labelledby="motion-heading"
      className="w-full md:w-[86%] lg:w-[78%] max-w-[1440px] mx-auto px-5 md:px-0 py-10 md:py-12 landing-rule border-t border-hero-border text-hero-ink"
    >
      <RevealOnScroll className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-hero-accent mb-2">
            Illustrative motion references
          </p>
          <h2 id="motion-heading" className="font-display text-[30px] sm:text-4xl md:text-[42px] leading-[1.12] tracking-[-0.025em] font-medium">
            Imagination in motion.
          </h2>
        </div>
        <p className="font-body text-sm leading-5 max-w-[42ch] md:text-right">
          These silent clips come from Pexels. Video generation in unrendered. is planned for V2.
        </p>
      </RevealOnScroll>
      <div
        className="grid grid-cols-1 min-[320px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5"
        onPlay={(event) => {
          const player = event.target;
          if (!(player instanceof HTMLVideoElement)) return;
          if (current.current !== player) current.current?.pause();
          current.current = player;
        }}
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
