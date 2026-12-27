"use client";

import {
  BRAND_NAME,
  BRAND_TAGLINE,
} from "@/lib/client/constants";
import {
  CONTROL_PILLARS,
  CREATIVE_COLLECTION,
  FAQ_ITEMS,
  HERO_NAV_ANCHORS,
  MODEL_GROUPS,
  USE_CASES,
  WORKFLOW_STEPS,
} from "@/lib/client/landing-content";
import { PlusIcon, UnrenderedMark } from "./icons";
import { TakeComparison } from "./take-comparison";
import { MotionStudies } from "./motion-studies";
import { RevealOnScroll } from "./ui/reveal-on-scroll";

interface LandingSectionsProps {
  onSelectPrompt: (prompt: string) => void;
  onReturnToComposer: () => void;
}

export function LandingSections({
  onSelectPrompt,
  onReturnToComposer,
}: LandingSectionsProps) {
  const [featured, sideA, sideB, ...wideRow] = CREATIVE_COLLECTION;

  return (
    <div className="relative z-20 w-full bg-hero-bg">
      {/* 2. The Creative Collection — Asymmetric Editorial Gallery (proportional framing across laptop & monitor) */}
      <section
        id="collection"
        aria-labelledby="collection-heading"
        className="w-full md:w-[86%] lg:w-[78%] max-w-[1440px] mx-auto px-5 md:px-0 py-10 md:py-12 border-t border-hero-border scroll-mt-6"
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
          <RevealOnScroll variant="slide-right" delayMs={80}>
            <p className="font-body text-[13.5px] leading-5 text-hero-ink/80 max-w-[34ch] md:text-right">
              Illustrative prompt references — select any direction to prefill the composer without starting a generation.
            </p>
          </RevealOnScroll>
        </div>

        {/* Top asymmetric split: 1 large feature + 2 stacked companion frames */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-6 mb-6">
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
                      <span className="font-label text-[12px] font-medium text-hero-accent">
                        {featured.eyebrow}
                      </span>
                      <span className="font-mono text-[10.5px] text-hero-ink/75">
                        {featured.sourceLabel}
                      </span>
                    </div>
                    <h3 className="font-display text-[24px] leading-[1.2] tracking-[-0.02em] font-medium text-hero-ink">
                      {featured.title}
                    </h3>
                    <p className="font-body text-[14px] leading-5 text-hero-ink/80 text-pretty max-w-[54ch]">
                      {featured.summary}
                    </p>
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => onSelectPrompt(featured.prompt)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-full bg-hero-surface-secondary text-hero-ink font-label text-[13px] font-medium leading-4 transition-colors duration-150 hover:bg-hero-surface-secondary-hover focus-visible:outline-hero-active cursor-pointer"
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
                  <div className="overflow-hidden rounded-[14px] bg-hero-surface-secondary aspect-[4/3] sm:w-[44%] shrink-0">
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
                      <span className="font-label text-[11.5px] font-medium text-hero-accent">
                        {item!.eyebrow}
                      </span>
                      <h3 className="font-display text-[19px] leading-[1.22] tracking-[-0.015em] font-medium text-hero-ink">
                        {item!.title}
                      </h3>
                      <p className="font-body text-[13px] leading-[18px] text-hero-ink/80 text-pretty">
                        {item!.summary}
                      </p>
                      <span className="font-mono text-[10.5px] text-hero-ink/75 pt-0.5">
                        {item!.sourceLabel}
                      </span>
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() => onSelectPrompt(item!.prompt)}
                        className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 rounded-full bg-hero-surface-secondary/90 text-hero-ink font-label text-[12.5px] font-medium leading-4 transition-colors duration-150 hover:bg-hero-surface-secondary-hover focus-visible:outline-hero-active cursor-pointer"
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
                      <span className="font-label text-[12px] font-medium text-hero-accent">
                        {item.eyebrow}
                      </span>
                      <span className="font-mono text-[10.5px] text-hero-ink/75">
                        {item.sourceLabel}
                      </span>
                    </div>
                    <h3 className="font-display text-[21px] leading-[1.2] tracking-[-0.015em] font-medium text-hero-ink">
                      {item.title}
                    </h3>
                    <p className="font-body text-[13.5px] leading-[19px] text-hero-ink/80 text-pretty">
                      {item.summary}
                    </p>
                  </div>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectPrompt(item.prompt)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-hero-surface-secondary/90 text-hero-ink font-label text-[12.5px] font-medium leading-4 transition-colors duration-150 hover:bg-hero-surface-secondary-hover focus-visible:outline-hero-active cursor-pointer"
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
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-hero-accent">
              How it works
            </span>
            <h2
              id="workflow-heading"
              className="font-display text-[30px] sm:text-[36px] leading-[1.15] tracking-[-0.025em] font-medium text-hero-ink"
            >
              From thought to reality.
            </h2>
            <p className="font-body text-[14.5px] leading-6 text-hero-ink/80">
              One transparent loop — every paid generation pauses for your review before it runs.
            </p>
          </RevealOnScroll>

          <ol className="relative grid grid-cols-1 md:grid-cols-5 gap-8 md:gap-5">
            {/* Drawing connecting rule on desktop */}
            <RevealOnScroll
              variant="line-grow"
              delayMs={120}
              className="hidden md:block absolute top-[15px] left-[24px] right-[24px] h-px bg-hero-ink/25 pointer-events-none"
            />

            {WORKFLOW_STEPS.map((step, idx) => (
              <RevealOnScroll key={step.number} delayMs={80 + idx * 85}>
                <li className="relative flex flex-row md:flex-col gap-4 md:gap-3.5 items-start">
                  <span className="relative z-10 inline-flex items-center justify-center w-8 h-8 rounded-full bg-hero-bg border border-hero-ink/35 font-mono text-[11.5px] font-medium text-hero-ink shrink-0">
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
              </RevealOnScroll>
            ))}
          </ol>
        </div>
      </section>

      {/* 4. One Idea. Multiple Takes. — Primary Product Demonstration */}
      <section
        id="takes"
        aria-labelledby="takes-heading"
        className="w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 2xl:px-20 py-12 md:py-16 scroll-mt-6"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
          <RevealOnScroll variant="slide-left" className="flex flex-col gap-2 max-w-xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-hero-accent">
              Verified conversation session
            </span>
            <h2
              id="takes-heading"
              className="font-display text-[32px] sm:text-[40px] md:text-[44px] leading-[1.1] tracking-[-0.025em] font-medium text-hero-ink"
            >
              One idea. Multiple takes.
            </h2>
          </RevealOnScroll>
          <RevealOnScroll variant="slide-right" delayMs={80}>
            <p className="font-body text-[14px] leading-5 text-hero-ink/80 max-w-[38ch] md:text-right">
              Actual two-turn output created through unrendered. on the fal Agent SDK — first generating the mug, then adding linen and eucalyptus in the same thread.
            </p>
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
        className="w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 2xl:px-20 py-12 md:py-14 border-t border-hero-border scroll-mt-6"
      >
        <RevealOnScroll className="flex flex-col gap-2 max-w-xl mb-7">
          <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-hero-accent">
            Built for imagination
          </span>
          <h2
            id="use-cases-heading"
            className="font-display text-[30px] sm:text-[36px] leading-[1.15] tracking-[-0.025em] font-medium text-hero-ink"
          >
            Six ways to begin a thread.
          </h2>
          <p className="font-body text-[14.5px] leading-6 text-hero-ink/80">
            Example prompts for everyday creative work — every link prefills the same studio composer without launching separate tools.
          </p>
        </RevealOnScroll>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-t border-hero-border">
          {USE_CASES.map((entry, idx) => (
            <RevealOnScroll key={entry.id} delayMs={idx * 40}>
              <div className="h-full flex flex-col justify-between gap-4 py-7 md:pr-8 border-b border-hero-border">
                <div className="flex flex-col gap-2">
                  <span className="font-mono text-[11px] text-hero-ink/75">
                    0{idx + 1}
                  </span>
                  <h3 className="font-display text-[21px] leading-6 font-medium text-hero-ink">
                    {entry.title}
                  </h3>
                  <p className="font-body text-[13.5px] leading-5 text-hero-ink/80 text-pretty">
                    {entry.description}
                  </p>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => onSelectPrompt(entry.prompt)}
                    className="inline-flex items-center gap-1.5 min-h-[34px] font-label text-[13px] font-medium text-hero-accent transition-colors duration-150 hover:text-hero-accent-hover focus-visible:outline-hero-active cursor-pointer underline underline-offset-4 decoration-hero-accent/40 hover:decoration-hero-accent"
                  >
                    <span>Use prompt: {entry.exampleLabel}</span>
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              </div>
            </RevealOnScroll>
          ))}
        </div>
      </section>

      {/* 6. Intelligence Behind the Canvas — Permitted Model Families */}
      <section
        id="models"
        aria-labelledby="models-heading"
        className="w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 2xl:px-20 py-10 md:py-14 scroll-mt-6"
      >
        <RevealOnScroll className="rounded-[28px] bg-hero-surface border border-hero-border p-6 sm:p-8 md:p-10 shadow-[0_14px_40px_-28px_rgba(53,61,106,0.2)]">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-10 lg:gap-12">
            <div className="flex flex-col gap-3.5">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-hero-accent">
                Intelligence behind the canvas
              </span>
              <h2
                id="models-heading"
                className="font-display text-[30px] sm:text-[36px] leading-[1.15] tracking-[-0.025em] font-medium text-hero-ink text-balance"
              >
                Different models. One conversation.
              </h2>
              <p className="font-body text-[14px] leading-6 text-hero-ink/80 text-pretty">
                The studio operates across GoStudio’s six permitted image endpoints through the fal Agent SDK. Before any live generation runs, the agent proposes an operation and you review the proposed model name before approving.
              </p>
              <p className="font-body text-[12.5px] leading-5 text-hero-ink/75 text-pretty">
                Model preferences steer selection rather than guaranteeing a specific provider endpoint or unlimited access. Live verification so far covers the two endpoints highlighted below.
              </p>
            </div>

            <div className="flex flex-col gap-8">
              {MODEL_GROUPS.map((group) => (
                <div key={group.id} className="flex flex-col gap-3">
                  <div className="flex flex-col gap-0.5 border-b border-hero-ink/15 pb-2">
                    <h3 className="font-title text-[14px] font-semibold text-hero-ink">
                      {group.title}
                    </h3>
                    <span className="font-body text-[12.5px] text-hero-ink/75">
                      {group.description}
                    </span>
                  </div>

                  <ul className="divide-y divide-hero-border">
                    {group.models.map((model, mIdx) => (
                      <li key={model.id} className="py-3">
                        <RevealOnScroll
                          delayMs={60 + mIdx * 65}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <code className="font-mono text-[13px] font-medium text-hero-ink">
                            {model.id}
                          </code>
                          <span
                            className={
                              model.liveVerified
                                ? "inline-flex items-center px-2.5 py-0.5 rounded-full bg-hero-ink text-hero-bg font-mono text-[10.5px] leading-4"
                                : "inline-flex items-center px-2.5 py-0.5 rounded-full bg-hero-surface-secondary text-hero-ink/85 font-mono text-[10.5px] leading-4"
                            }
                          >
                            {model.liveVerified
                              ? "Live-verified"
                              : "Permitted · untested live"}
                          </span>
                        </RevealOnScroll>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* 7. Creativity, With Control — Sticky Heading + Editorial List */}
      <section
        id="control"
        aria-labelledby="control-heading"
        className="w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 2xl:px-20 py-10 md:py-14 border-t border-hero-border scroll-mt-6"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-10 lg:gap-16 items-start">
          <RevealOnScroll className="lg:sticky lg:top-10 flex flex-col gap-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-hero-accent">
              Built for trust
            </span>
            <h2
              id="control-heading"
              className="font-display text-[30px] sm:text-[36px] leading-[1.15] tracking-[-0.025em] font-medium text-hero-ink"
            >
              Creativity, with control.
            </h2>
            <p className="font-body text-[14.5px] leading-6 text-hero-ink/80 max-w-[34ch]">
              Deliberate guardrails keep every turn legible, recoverable, and under your approval.
            </p>
          </RevealOnScroll>

          <ul className="divide-y divide-hero-border border-t border-hero-border lg:border-t-0">
            {CONTROL_PILLARS.map((pillar, idx) => (
              <RevealOnScroll key={pillar.title} delayMs={idx * 40}>
                <li className="py-5 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-8">
                  <h3 className="font-title text-[15px] font-semibold text-hero-ink sm:w-[40%] shrink-0">
                    {pillar.title}
                  </h3>
                  <p className="font-body text-[13.5px] leading-5 text-hero-ink/80 text-pretty">
                    {pillar.description}
                  </p>
                </li>
              </RevealOnScroll>
            ))}
          </ul>
        </div>
      </section>

      {/* 8. FAQ — Native accessible <details> disclosures in widescreen 2-col layout */}
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 2xl:px-20 py-10 md:py-14 border-t border-hero-border scroll-mt-6"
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

      {/* 9. Closing CTA & Editorial Footer */}
      <section
        id="closing-cta"
        aria-labelledby="closing-cta-heading"
        className="w-full bg-hero-surface/70 border-t border-hero-border"
      >
        <div className="w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 2xl:px-20 py-12 md:py-16 flex flex-col items-center text-center gap-6">
          <RevealOnScroll className="flex flex-col items-center gap-5">
            <h2
              id="closing-cta-heading"
              className="font-display text-[34px] sm:text-[42px] md:text-[48px] leading-[1.1] tracking-[-0.025em] font-medium text-hero-ink text-balance max-w-[18ch]"
            >
              Your next idea is still unrendered.
            </h2>
            <button
              type="button"
              onClick={onReturnToComposer}
              className="inline-flex items-center justify-center min-h-[46px] px-7 py-3 rounded-full bg-hero-accent text-white font-label text-[14.5px] font-medium leading-5 transition-colors duration-150 hover:bg-hero-accent-hover focus-visible:outline-hero-active cursor-pointer"
            >
              Create a visual
            </button>
          </RevealOnScroll>
        </div>

        <footer className="w-full border-t border-hero-border">
          <div className="w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 2xl:px-20 py-8 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-center gap-2.5 sm:gap-4 text-center sm:text-left">
              <div className="flex items-center gap-2">
                <UnrenderedMark className="h-[26px] w-auto shrink-0" />
                <span className="font-headline text-[18px] font-medium tracking-[-0.025em] text-hero-ink">
                  {BRAND_NAME.replace(/\.$/, "")}
                  <span className="text-hero-active">.</span>
                </span>
              </div>
              <span className="hidden sm:inline text-hero-ink/40" aria-hidden="true">
                ·
              </span>
              <span className="font-body text-[12.5px] text-hero-ink/80">
                {BRAND_TAGLINE}
              </span>
            </div>

            <nav aria-label="Footer section links" className="flex flex-wrap items-center justify-center gap-5">
              {HERO_NAV_ANCHORS.map((link) => (
                <a
                  key={link.id}
                  href={link.href}
                  className="font-label text-[12.5px] font-medium text-hero-ink/80 transition-colors duration-150 hover:text-hero-ink focus-visible:outline-hero-active rounded-sm"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <span className="font-mono text-[11px] text-hero-ink/75">
              Powered by fal Agent SDK
            </span>
          </div>
        </footer>
      </section>
    </div>
  );
}
