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
import { SparkleIcon } from "./icons";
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

  function handleStarterClick(starterPrompt: string) {
    onPromptChange(starterPrompt);
    textareaRef.current?.focus();
  }

  return (
    <main className="relative flex-1 w-full flex flex-col justify-between overflow-x-clip">
      <h1 className="sr-only">
        unrendered. — What are we creating today?
      </h1>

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
              <p className="font-display text-[22px] lg:text-[26px] leading-[1.18] tracking-[-0.025em] font-medium text-hero-ink max-w-[13ch] justify-self-end text-right lg:text-left lg:justify-self-start lg:pl-8 xl:pl-14">
                {BRAND_STATEMENT}
              </p>

              <div aria-hidden="true" />

              <p className="font-display text-[22px] lg:text-[26px] leading-[1.18] tracking-[-0.025em] font-medium text-hero-ink justify-self-start lg:justify-self-end text-left lg:text-right lg:pr-8 xl:pr-14">
                <span className="block whitespace-nowrap">Imagined by you.</span>
                <span className="block whitespace-nowrap text-hero-ink/65">Rendered by AI.</span>
              </p>
            </div>
          </div>

          {/* Mobile compact vertical statement stack */}
          <div className="relative z-10 md:hidden flex flex-col items-center text-center gap-1 -mt-2 mb-3 px-2">
            <p className="font-display text-[20px] leading-[1.2] tracking-[-0.02em] font-medium text-hero-ink">
              {BRAND_STATEMENT}
            </p>
            <p className="font-body text-[13px] leading-5 text-hero-ink/65">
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
          className="w-full rounded-[24px] bg-hero-surface border border-hero-border p-3.5 sm:p-5 shadow-[0_18px_46px_-28px_rgba(49,61,55,0.28)] flex flex-col gap-3 text-left transition-colors duration-150 focus-within:border-hero-accent/55 focus-within:ring-2 focus-within:ring-hero-accent/15"
        >
          <label htmlFor="welcome-prompt" className="sr-only">
            What are we creating today?
          </label>
          <textarea
            ref={textareaRef}
            id="welcome-prompt"
            rows={2}
            value={prompt}
            onChange={(event) => onPromptChange(event.target.value)}
            onFocus={() => setPromptFocused(true)}
            onBlur={() => setPromptFocused(false)}
            onKeyDown={handleKeyDown}
            disabled={isSubmitting}
            placeholder="What are we creating today?"
            className="w-full resize-none border-0 bg-transparent p-0 font-body text-[15px] sm:text-[16px] leading-6 text-hero-ink placeholder:text-hero-ink/45 focus:outline-none focus-visible:outline-none disabled:opacity-60 min-h-[54px] sm:min-h-[60px]"
          />

          <div className="flex items-center justify-between gap-2 sm:gap-3 pt-2.5 sm:pt-3 border-t border-hero-border/60">
            <div
              className="flex items-center gap-1 sm:gap-1.5"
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
                        ? "inline-flex items-center justify-center min-h-[34px] px-2.5 sm:px-3.5 py-1 rounded-full bg-hero-ink text-hero-bg font-mono text-[11.5px] sm:text-[12px] font-medium leading-4 transition-colors duration-150 cursor-pointer"
                        : "inline-flex items-center justify-center min-h-[34px] px-2.5 sm:px-3.5 py-1 rounded-full bg-transparent text-hero-ink/75 border border-hero-border font-mono text-[11.5px] sm:text-[12px] font-medium leading-4 transition-colors duration-150 hover:border-hero-ink/40 hover:text-hero-ink cursor-pointer"
                    }
                  >
                    {option.id}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="font-mono text-[11px] leading-4 text-hero-ink/45 hidden sm:inline">
                Enter to send
              </span>
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[40px] sm:min-h-[42px] px-4 sm:px-5 py-2 rounded-full bg-hero-accent text-white font-label text-[13.5px] sm:text-[14px] font-medium leading-5 transition-colors duration-150 hover:bg-hero-accent-hover disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                <SparkleIcon className="w-[15px] h-[15px] sm:w-[16px] sm:h-[16px]" />
                <span>
                  {isSubmitting
                    ? "Submitting…"
                    : sessionReady
                      ? "Create visual"
                      : "Connecting…"}
                </span>
              </button>
            </div>
          </div>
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
              className="inline-flex items-center min-h-[34px] px-3.5 py-1.5 rounded-full bg-transparent border border-hero-border/90 font-body text-[12.5px] leading-4 text-hero-ink/80 transition-colors duration-150 hover:bg-hero-surface/85 hover:border-hero-ink/40 hover:text-hero-ink cursor-pointer"
            >
              {starter.title}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-4 text-center">
          <span className="font-body text-[11px] leading-4 text-hero-ink/50">
            Framing is a prompt preference; final size depends on the agent.
          </span>

          {mode === "mock" ? (
            <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-hero-ink/60 shrink-0">
              <span>Demo scenario:</span>
              <select
                aria-label="Mock test scenario"
                value={mockScenario}
                onChange={(event) =>
                  onMockScenarioChange(event.target.value as MockScenario)
                }
                className="rounded-full bg-hero-surface/80 border border-hero-border px-2.5 py-1 text-[11px] font-mono text-hero-ink focus:outline-none cursor-pointer"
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
    </main>
  );
}
