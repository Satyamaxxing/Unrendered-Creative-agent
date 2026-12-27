"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import styles from "./workflow.module.css";
import {
  CREATIVE_COLLECTION,
  FAQ_ITEMS,
  USE_CASES,
  WORKFLOW_STEPS,
} from "@/lib/client/landing-content";
import { ModelShowcase } from "./model-showcase";
import { PlusIcon } from "./icons";
import { TakeComparison } from "./take-comparison";
import { MotionStudies } from "./motion-studies";
import { RevealOnScroll } from "./ui/reveal-on-scroll";

function Workflow() {
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = list.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      // Replay only after the whole timeline has left the viewport.
      if (!entry.isIntersecting) delete el.dataset.playing;
      else if (entry.intersectionRatio >= 0.25) el.dataset.playing = "true";
    }, { threshold: [0, 0.25] });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <ol ref={list} className={styles.workflow}>
      {WORKFLOW_STEPS.map((step, idx) => (
        <li key={step.number} style={{ "--step": idx } as CSSProperties}>
          <span aria-hidden="true" className={styles.track}><span /></span>
          <span className={`${styles.number} font-mono`}>
            {step.number}
          </span>
          <div className="flex flex-col gap-1.5">
            <h3 className="font-display text-[20px] leading-6 font-medium text-hero-ink">
              {step.title}
            </h3>
            <p className="font-body text-[13.5px] leading-[20px] text-hero-ink/80 text-pretty">
              {step.description}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

interface LandingSectionsProps {
  onSelectPrompt: (prompt: string) => void;
}

export function LandingSections({
  onSelectPrompt,
}: LandingSectionsProps) {
  const [featured, sideA, sideB, ...wideRow] = CREATIVE_COLLECTION;

  return (
    <div className="relative z-20 w-full bg-hero-bg">
      {/* 2. The Creative Collection — Asymmetric Editorial Gallery (proportional framing across laptop & monitor) */}
      <section
        id="collection"
        aria-labelledby="collection-heading"
        className="w-full md:w-[86%] lg:w-[78%] max-w-[1440px] mx-auto px-5 md:px-0 py-10 md:py-12 landing-rule border-t border-hero-border scroll-mt-6"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 md:mb-8">
          <RevealOnScroll variant="slide-left" className="flex flex-col gap-2 max-w-xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-hero-accent">
              The Creative Collection
            </span>
            <h2
              id="collection-heading"
              className="font-display text-[30px] sm:text-[36px] md:text-[42px] leading-[1.12] tracking-[-0.025em] font-medium text-hero-ink text-balance"
            >
              Imagination has no default setting.
            </h2>
          </RevealOnScroll>
        </div>

        {/* Top asymmetric split: 1 large feature + 2 stacked companion frames */}
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-6 mb-6">
          {featured ? (
            <RevealOnScroll variant="image-unveil" className="h-full">
              <article className="group h-full flex flex-col justify-between gap-4 rounded-[24px] bg-hero-surface border border-hero-border p-4 sm:p-5 shadow-[0_14px_38px_-26px_rgba(53,61,106,0.2)]">
                <div className="flex flex-col gap-4">
                  <div className="overflow-hidden rounded-[16px] bg-hero-surface-secondary aspect-[4/3] lg:aspect-auto lg:h-[clamp(240px,30vh,380px)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={featured.imageSrc}
                      alt={featured.imageAlt}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-label text-[14px] font-medium text-hero-accent">
                        {featured.eyebrow}
                      </span>
                    </div>
                    <h3 className="font-display text-[27px] md:text-[30px] leading-[1.2] tracking-[-0.02em] font-medium text-hero-ink">
                      {featured.title}
                    </h3>
                    <p className="font-body text-[16px] leading-6 text-hero-ink/80 text-pretty max-w-[54ch]">
                      {featured.summary}
                    </p>
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => onSelectPrompt(featured.prompt)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-full bg-hero-surface-secondary text-hero-ink font-label text-[14px] font-medium leading-5 transition-colors duration-150 hover:bg-hero-surface-secondary-hover focus-visible:outline-hero-active cursor-pointer"
                  >
                    <span>Try this direction</span>
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              </article>
            </RevealOnScroll>
          ) : null}

          <div className="flex flex-col gap-6">
            {[sideA, sideB].filter(Boolean).map((item, idx) => (
              <RevealOnScroll
                key={item!.id}
                variant="image-unveil"
                delayMs={100 + idx * 95}
                className="flex-1"
              >
                <article className="group h-full flex flex-col sm:flex-row lg:flex-row gap-4 rounded-[22px] bg-hero-surface border border-hero-border p-4 shadow-[0_12px_30px_-24px_rgba(53,61,106,0.18)]">
                  <div className="overflow-hidden rounded-[14px] bg-hero-surface-secondary aspect-[4/3] sm:w-[40%] 2xl:w-[44%] shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item!.imageSrc}
                      alt={item!.imageAlt}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    />
                  </div>
                  <div className="flex-1 flex flex-col justify-between gap-3 py-0.5">
                    <div className="flex flex-col gap-1">
                      <span className="font-label text-[14px] font-medium text-hero-accent">
                        {item!.eyebrow}
                      </span>
                      <h3 className="font-display text-[23px] xl:text-[24px] leading-[1.22] tracking-[-0.015em] font-medium text-hero-ink">
                        {item!.title}
                      </h3>
                      <p className="font-body text-[16px] leading-6 text-hero-ink/80 text-pretty">
                        {item!.summary}
                      </p>
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() => onSelectPrompt(item!.prompt)}
                        className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 rounded-full bg-hero-surface-secondary/90 text-hero-ink font-label text-[14px] font-medium leading-5 transition-colors duration-150 hover:bg-hero-surface-secondary-hover focus-visible:outline-hero-active cursor-pointer"
                      >
                        <span>Try this direction</span>
                        <span aria-hidden="true">→</span>
                      </button>
                    </div>
                  </div>
                </article>
              </RevealOnScroll>
            ))}
          </div>
        </div>

        {/* Bottom row: 2 wide editorial studies */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {wideRow.map((item, idx) => (
            <RevealOnScroll key={item.id} variant="image-unveil" delayMs={idx * 100}>
              <article className="group h-full flex flex-col justify-between gap-4 rounded-[22px] bg-hero-surface border border-hero-border p-4 shadow-[0_12px_30px_-24px_rgba(53,61,106,0.18)]">
                <div className="flex flex-col gap-3.5">
                  <div className="overflow-hidden rounded-[14px] bg-hero-surface-secondary aspect-[4/3] max-h-[clamp(190px,26vh,320px)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.imageSrc}
                      alt={item.imageAlt}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-label text-[14px] font-medium text-hero-accent">
                        {item.eyebrow}
                      </span>
                    </div>
                    <h3 className="font-display text-[25px] md:text-[27px] leading-[1.2] tracking-[-0.015em] font-medium text-hero-ink">
                      {item.title}
                    </h3>
                    <p className="font-body text-[16px] leading-6 text-hero-ink/80 text-pretty">
                      {item.summary}
                    </p>
                  </div>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectPrompt(item.prompt)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-hero-surface-secondary/90 text-hero-ink font-label text-[14px] font-medium leading-5 transition-colors duration-150 hover:bg-hero-surface-secondary-hover focus-visible:outline-hero-active cursor-pointer"
                  >
                    <span>Try this direction</span>
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              </article>
            </RevealOnScroll>
          ))}
        </div>
      </section>

      <MotionStudies />

      {/* 3. From Thought to Reality — Connected 5-step editorial workflow */}
      <section
        id="how-it-works"
        aria-labelledby="workflow-heading"
        className="w-full bg-hero-surface/65 border-y border-hero-border scroll-mt-6"
      >
        <div className="w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 2xl:px-20 py-12 md:py-16">
          <RevealOnScroll className="flex flex-col gap-2 max-w-xl mb-9">
            <h2
              id="workflow-heading"
              className="font-display text-[30px] sm:text-[36px] leading-[1.15] tracking-[-0.025em] font-medium text-hero-ink"
            >
              From thought to reality.
            </h2>
          </RevealOnScroll>

          <Workflow />
        </div>
      </section>

      {/* 4. One Idea. Multiple Takes. — Primary Product Demonstration */}
      <section
        id="takes"
        aria-labelledby="takes-heading"
        className="w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 2xl:px-20 pt-16 pb-12 md:pt-24 md:pb-16 scroll-mt-6"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-9 md:mb-12">
          <RevealOnScroll variant="slide-left" className="flex flex-col gap-2 max-w-4xl">
            <h2
              id="takes-heading"
              className="font-display text-[40px] sm:text-[48px] md:text-[56px] lg:text-[64px] text-balance leading-[1.1] tracking-[-0.025em] font-medium text-hero-ink"
            >
              One idea. Multiple takes.
            </h2>
          </RevealOnScroll>
        </div>

        <RevealOnScroll variant="fade-up" delayMs={100}>
          <TakeComparison />
        </RevealOnScroll>
      </section>

      {/* 5. Built for Imagination — Open Typographic Ledger (not identical boxes) */}
      <section
        id="use-cases"
        aria-labelledby="use-cases-heading"
        className="w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 2xl:px-20 py-16 md:py-20 landing-rule border-t border-hero-border scroll-mt-6"
      >
        <RevealOnScroll className="flex flex-col gap-4 max-w-4xl mb-9 md:mb-12">
          <h2
            id="use-cases-heading"
            className="font-display text-[40px] sm:text-[48px] md:text-[56px] lg:text-[64px] text-balance leading-[1.1] tracking-[-0.025em] font-medium text-hero-ink"
          >
            Six ways to begin a thread.
          </h2>
          <p className="font-body text-[17px] md:text-[19px] leading-7 text-hero-ink/80">
            Choose a prompt, then make it your own.
          </p>
        </RevealOnScroll>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 border-t border-hero-border">
          {USE_CASES.map((entry, idx) => (
            <RevealOnScroll key={entry.id} delayMs={idx * 40}>
              <div className="h-full flex flex-col justify-between gap-5 py-8 md:py-10 md:pr-8 border-b border-hero-border">
                <div className="flex flex-col gap-3">
                  <span className="font-mono text-[14px] tracking-widest text-hero-accent">
                    0{idx + 1}
                  </span>
                  <h3 className="font-display text-[27px] lg:text-[30px] leading-[1.16] tracking-[-0.02em] font-medium text-hero-ink">
                    {entry.title}
                  </h3>
                  <p className="font-body text-[17px] leading-6 text-hero-ink/80 text-pretty">
                    {entry.description}
                  </p>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => onSelectPrompt(entry.prompt)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] text-left font-label text-[16px] font-medium text-hero-accent transition-colors duration-150 hover:text-hero-accent-hover focus-visible:outline-hero-active cursor-pointer underline underline-offset-4 decoration-hero-accent/40 hover:decoration-hero-accent"
                  >
                    <span><span className="sr-only">Use prompt: </span>{entry.exampleLabel}</span>
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              </div>
            </RevealOnScroll>
          ))}
        </div>
      </section>

      <ModelShowcase />

      {/* 7. FAQ — Native accessible <details> disclosures in widescreen 2-col layout */}
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 2xl:px-20 py-10 md:py-14 landing-rule border-t border-hero-border scroll-mt-6"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] gap-8 lg:gap-16 items-start">
          <RevealOnScroll className="lg:sticky lg:top-10 flex flex-col gap-2.5">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-hero-accent">
              FAQ
            </span>
            <h2
              id="faq-heading"
              className="font-display text-[30px] sm:text-[36px] leading-[1.15] tracking-[-0.025em] font-medium text-hero-ink"
            >
              Frequently asked questions.
            </h2>
            <p className="font-body text-[14px] leading-6 text-hero-ink/80 max-w-[32ch]">
              Honest answers on what unrendered. supports today and what comes later.
            </p>
          </RevealOnScroll>

          <div className="divide-y divide-hero-border border-y border-hero-border">
            {FAQ_ITEMS.map((item) => (
              <details
                key={item.id}
                className="group"
              >
                <summary className="list-none [&::-webkit-details-marker]:hidden py-5 flex items-center justify-between gap-4 cursor-pointer rounded-sm focus-visible:outline-hero-active">
                  <span className="font-title text-[15.5px] font-medium leading-6 text-hero-ink">
                    {item.question}
                  </span>
                  <span
                    aria-hidden="true"
                    className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-hero-surface-secondary text-hero-ink shrink-0 transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none"
                  >
                    <PlusIcon className="w-3.5 h-3.5" />
                  </span>
                </summary>
                <p className="unrendered-faq-body pb-5 pr-10 font-body text-[14px] leading-6 text-hero-ink/80 text-pretty">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
