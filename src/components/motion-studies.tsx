"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { CREATIVE_COLLECTION } from "@/lib/client/landing-content";
import styles from "./motion-studies.module.css";

const studies = [
  { id: "botanical-serum", title: "Botanical light", move: "Slow push-in", style: styles.push },
  { id: "pourover-set", title: "Morning ritual", move: "Pan right", style: styles.right },
  { id: "brass-lamp", title: "Brushed brass", move: "Pan left", style: styles.left },
  { id: "editorial-dusk", title: "Last light", move: "Slow pull-back", style: styles.pull },
];

export function MotionStudies() {
  const [active, setActive] = useState<string | null>(null);
  const [reduced, setReduced] = useState(false);
  const gallery = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    function update() {
      setReduced(preference.matches);
      setActive(null);
    }
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!active || reduced) return;
    const frame = gallery.current?.querySelector("[data-playing=true]");
    if (!frame) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) {
        setActive(current => current === active ? null : current);
      }
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, [active, reduced]);

  return (
    <section
      id="motion"
      aria-labelledby="motion-heading"
      className="w-full md:w-[86%] lg:w-[78%] max-w-[1440px] mx-auto px-5 md:px-0 py-10 md:py-12 border-t border-hero-border text-hero-ink"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-hero-accent mb-2">
            Illustrative motion studies
          </p>
          <h2 id="motion-heading" className="font-display text-[30px] sm:text-4xl md:text-[42px] leading-[1.12] tracking-[-0.025em] font-medium">
            Imagination in motion.
          </h2>
        </div>
        <p className="font-body text-sm leading-5 max-w-[42ch] md:text-right">
          These previews animate still images. AI video generation is planned for V2.
        </p>
      </div>
      {reduced && <p className="mb-4 text-sm">Reduced motion is on. Switch between still frames to compare the framing.</p>}
      <div ref={gallery} className="grid md:grid-cols-2 gap-5">
        {studies.map(({ id, title, move, style }, index) => {
          const item = CREATIVE_COLLECTION.find(image => image.id === id);
          if (!item) return null;
          const selected = active === id;
          const action = reduced
            ? selected ? "First frame" : "Last frame"
            : selected ? "Pause" : "Play";
          return (
            <figure key={id} data-playing={selected} className="relative isolate overflow-hidden rounded-[20px] aspect-[3/2] sm:aspect-video bg-hero-surface">
              <Image
                fill
                src={item.imageSrc}
                alt={item.imageAlt}
                sizes="(min-width: 1846px) 720px, (min-width: 1024px) 39vw, (min-width: 768px) 43vw, 100vw"
                className={`object-cover ${styles.frame} ${style}`}
              />
              <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-4 lg:p-6 pt-16 lg:pt-20 bg-linear-to-t from-black/80 via-black/40 to-transparent text-white">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest">0{index + 1} / {move}</p>
                  <h3 className="font-display text-xl lg:text-2xl leading-tight mt-1">{title}</h3>
                </div>
                <button
                  type="button"
                  aria-label={`${action} — ${title}`}
                  onClick={() => setActive(selected ? null : id)}
                  className="shrink-0 inline-flex items-center justify-center gap-2 rounded-full min-h-11 min-w-11 px-3.5 bg-hero-bg text-hero-accent font-label text-sm font-medium cursor-pointer hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                >
                  {!reduced && (
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
                      <path d={selected ? "M3 2h4v12H3zM9 2h4v12H9z" : "M3 1 15 8 3 15Z"} />
                    </svg>
                  )}
                  {action}
                </button>
              </figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}
