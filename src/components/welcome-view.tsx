"use client";

import { useState, type KeyboardEvent, type RefObject } from "react";
import type { AgentMode } from "@/lib/agent/config";
import type { MockScenario } from "@/lib/agent/types";
import {
  ASPECT_RATIO_OPTIONS,
  BRAND_STATEMENT,
  MOCK_SCENARIO_OPTIONS,
  STARTER_DIRECTIONS,
  type AspectRatioOption,
} from "@/lib/client/constants";
import { ParticleAgent, type ParticleAgentState } from "./ui/particle-agent";

interface WelcomeViewProps {
  mode: AgentMode | null;
  prompt: string;
  onPromptChange: (value: string) => void;
  selectedRatio: AspectRatioOption["id"] | null;
  onSelectRatio: (ratio: AspectRatioOption["id"] | null) => void;
  mockScenario: MockScenario;
  onMockScenarioChange: (scenario: MockScenario) => void;
  onSubmit: () => void;
  canSubmit: boolean;
  isSubmitting: boolean;
  sessionReady: boolean;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  noticeBanner?: React.ReactNode;
}

export function WelcomeView({
  mode,
  prompt,
  onPromptChange,
  selectedRatio,
  onSelectRatio,
  mockScenario,
  onMockScenarioChange,
  onSubmit,
  canSubmit,
  isSubmitting,
  sessionReady,
  textareaRef,
  noticeBanner,
}: WelcomeViewProps) {
  const [promptFocused, setPromptFocused] = useState(false);

  // Strictly reflect real interaction/request state — never fabricate AI activity.
  const agentState: ParticleAgentState = isSubmitting
    ? "thinking"
    : promptFocused || prompt.trim().length > 0
      ? "listening"
      : "idle";

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (canSubmit) {
        onSubmit();
      }
    }
  }

  function handleStarterClick(
    starterPrompt: string,
    scrollToTop = false,
  ) {
    onPromptChange(starterPrompt);
    if (scrollToTop) {
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      window.scrollTo({
        top: 0,
        behavior: reduced ? "auto" : "smooth",
      });
    }
    textareaRef.current?.focus({ preventScroll: scrollToTop });
  }

  return (
    <main className="relative flex-1 w-full flex flex-col overflow-x-clip">
      <h1 className="sr-only">
        unrendered. — What are we creating today?
      </h1>

      {/* First viewport: serene immersive hero */}
      <div className="relative w-full min-h-[calc(100svh-120px)] md:min-h-[calc(100svh-68px)] flex flex-col justify-between">
      {/* Upper immersive stage: full-bleed transparent WebGL bust + flanking editorial lines */}
      <section
        aria-label="Creative studio hero"
        className="relative w-full flex-1 flex flex-col justify-end md:justify-center pt-0 pb-3 md:pb-4"
      >
        <div className="relative w-full max-w-[1440px] mx-auto px-5 md:px-10">
          {/* Particle stage spans full hero width so arrival particles breathe without clipping */}
          <div className="relative w-full h-[230px] sm:h-[280px] md:h-[325px] lg:h-[365px] flex items-center justify-center">
            <ParticleAgent
              state={agentState}
              followCursor={true}
              className="absolute -inset-x-6 -top-8 -bottom-10 md:-inset-x-12 md:-top-10 md:-bottom-12"
              slotClassName="h-[80%] sm:h-[82%] md:h-[84%] w-full max-w-[520px]"
            />

            {/* Desktop flanking editorial typography */}
            <div className="relative z-10 hidden md:grid w-full grid-cols-[minmax(0,1fr)_minmax(280px,420px)_minmax(0,1fr)] items-center gap-6 lg:gap-10 pointer-events-none">
              <p className="font-display text-[22px] lg:text-[26px] leading-[1.18] tracking-[-0.025em] font-medium text-hero-ink justify-self-end text-right lg:text-left lg:justify-self-start lg:pl-8 xl:pl-14">
                <span className="block whitespace-nowrap">Imagined by you.</span>
                <span className="block whitespace-nowrap text-hero-ink/75">Rendered by AI.</span>
              </p>

              <div aria-hidden="true" />

              <p className="font-display text-[22px] lg:text-[26px] leading-[1.18] tracking-[-0.025em] font-medium text-hero-ink max-w-[13ch] justify-self-start lg:justify-self-end text-left lg:text-right lg:pr-8 xl:pr-14">
                {BRAND_STATEMENT}
              </p>
            </div>
          </div>

          {/* Mobile compact vertical statement stack */}
          <div className="relative z-10 md:hidden flex flex-col items-center text-center gap-1 -mt-2 mb-3 px-2">
            <p className="font-display text-[20px] leading-[1.2] tracking-[-0.02em] font-medium text-hero-ink">
              {BRAND_STATEMENT}
            </p>
            <p className="font-body text-[13px] leading-5 text-hero-ink/80">
              Imagined by you. Rendered by AI.
            </p>
          </div>
        </div>
      </section>

      {/* Lower floating composer + compact starter prompts */}
      <section className="relative z-20 w-full max-w-[720px] mx-auto px-4 sm:px-6 pb-2 md:pb-3 flex flex-col gap-3">
        {noticeBanner ? (
          <div className="w-full">{noticeBanner}</div>
        ) : null}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (canSubmit) onSubmit();
          }}
          className="w-full rounded-[32px] bg-hero-surface border border-hero-border px-6 py-4 sm:px-7 sm:py-4.5 shadow-[0_14px_38px_-26px_rgba(53,61,106,0.2)] flex items-end justify-between gap-4 text-left transition-colors duration-150 focus-within:border-hero-active focus-within:ring-2 focus-within:ring-hero-active/30"
        >
          <div className="flex-1 min-w-0 flex flex-col gap-3">
            <label htmlFor="welcome-prompt" className="sr-only">
              What are we creating today?
            </label>
            <textarea
              ref={textareaRef}
              id="welcome-prompt"
              rows={1}
              value={prompt}
              onChange={(event) => onPromptChange(event.target.value)}
              onFocus={() => setPromptFocused(true)}
              onBlur={() => setPromptFocused(false)}
              onKeyDown={handleKeyDown}
              disabled={isSubmitting}
              placeholder="What are we creating today?"
              className="w-full resize-none border-0 bg-transparent p-0 font-body text-[15px] sm:text-[16px] leading-6 text-hero-ink placeholder:text-hero-ink/80 focus:outline-none focus-visible:outline-none disabled:opacity-60 min-h-[26px] max-h-[140px] [field-sizing:content]"
            />

            <div
              className="flex items-center gap-1 sm:gap-2"
              role="group"
              aria-label="Preferred framing (appended to prompt)"
            >
              {ASPECT_RATIO_OPTIONS.map((option) => {
                const selected = selectedRatio === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    aria-label={option.label}
                    title={`${option.label} — adds framing preference to prompt`}
                    onClick={() => onSelectRatio(selected ? null : option.id)}
                    className={
                      selected
                        ? "inline-flex items-center justify-center min-h-[30px] px-3.5 py-1 rounded-full bg-hero-ink text-hero-bg font-body text-[13px] font-medium leading-4 transition-colors duration-150 focus-visible:outline-hero-active cursor-pointer"
                        : "inline-flex items-center justify-center min-h-[30px] px-3 py-1 rounded-full bg-transparent text-hero-ink/85 font-body text-[13px] font-medium leading-4 transition-colors duration-150 hover:bg-hero-surface-secondary/75 hover:text-hero-ink focus-visible:outline-hero-active cursor-pointer"
                    }
                  >
                    {option.id}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            className="shrink-0 inline-flex items-center justify-center min-h-[42px] px-6 sm:px-7 py-2.5 rounded-full bg-hero-accent text-white font-label text-[14px] font-medium leading-5 transition-colors duration-150 hover:bg-hero-accent-hover focus-visible:outline-hero-active disabled:opacity-90 disabled:hover:bg-hero-accent disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            {isSubmitting
              ? "Submitting…"
              : sessionReady
                ? "Create visual"
                : "Connecting…"}
          </button>
        </form>

        {/* Compact starter prompt suggestions (prefill only — never auto-submit) */}
        <div
          className="flex flex-wrap items-center justify-center gap-2 pt-0.5"
          aria-label="Creative starter prompts"
        >
          {STARTER_DIRECTIONS.map((starter) => (
            <button
              key={starter.id}
              type="button"
              onClick={() => handleStarterClick(starter.prompt)}
              title={starter.summary}
              className="inline-flex items-center min-h-[34px] px-3.5 py-1.5 rounded-full bg-hero-surface-secondary/85 border border-hero-border font-body text-[12.5px] leading-4 text-hero-ink transition-colors duration-150 hover:bg-hero-surface-secondary-hover focus-visible:outline-hero-active cursor-pointer"
            >
              {starter.title}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-4 text-center">
          <span className="font-body text-[11px] leading-4 text-hero-ink/75">
            Framing is a prompt preference; final size depends on the agent.
          </span>

          {mode === "mock" ? (
            <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-hero-ink/85 shrink-0">
              <span>Demo scenario:</span>
              <select
                aria-label="Mock test scenario"
                value={mockScenario}
                onChange={(event) =>
                  onMockScenarioChange(event.target.value as MockScenario)
                }
                className="rounded-full bg-hero-surface-secondary border border-hero-border px-2.5 py-1 text-[11px] font-mono text-hero-ink focus-visible:outline-hero-active cursor-pointer"
              >
                {MOCK_SCENARIO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      </section>
      </div>

      {/* Below the fold: scrollable visual starter directions */}
      <section
        aria-label="Creative starter directions"
        className="relative z-20 w-full max-w-[1040px] mx-auto px-4 sm:px-6 md:px-10 pt-10 pb-12 md:pt-14 md:pb-16 flex flex-col gap-5 border-t border-hero-border"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-title text-[16px] font-semibold leading-5 text-hero-ink">
            Start from a creative direction
          </h2>
          <span className="font-label text-[12px] font-medium leading-4 text-hero-ink/75">
            Click any card to prefill
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6 items-stretch">
          {STARTER_DIRECTIONS.map((starter) => (
            <button
              key={starter.id}
              type="button"
              onClick={() => handleStarterClick(starter.prompt, true)}
              className="text-left h-full rounded-[18px] bg-hero-surface border border-hero-border p-4 flex flex-col gap-2.5 shadow-[0_12px_32px_-24px_rgba(53,61,106,0.22)] transition-colors duration-150 hover:bg-hero-surface-secondary hover:border-hero-ink/30 focus-visible:outline-hero-active cursor-pointer"
            >
              {/* Local supplied reference asset */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={starter.imageSrc}
                alt={starter.imageAlt}
                className="w-full h-48 object-cover rounded-[12px] bg-hero-surface-secondary"
              />
              <div className="flex flex-col gap-1 pt-1">
                <span className="font-label text-[12px] font-medium leading-4 text-hero-accent">
                  {starter.eyebrow}
                </span>
                <span className="font-title text-[15px] font-semibold leading-5 text-hero-ink">
                  {starter.title}
                </span>
              </div>
              <p className="font-body text-[13px] leading-[18px] text-hero-ink/80 text-pretty">
                {starter.summary}
              </p>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
