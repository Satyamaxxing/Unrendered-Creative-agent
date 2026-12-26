"use client";

import type { KeyboardEvent, RefObject } from "react";
import type { AgentMode } from "@/lib/agent/config";
import type { MockScenario } from "@/lib/agent/types";
import {
  ASPECT_RATIO_OPTIONS,
  BRAND_STATEMENT,
  BRAND_TAGLINE,
  MOCK_SCENARIO_OPTIONS,
  STARTER_DIRECTIONS,
  type AspectRatioOption,
} from "@/lib/client/constants";
import { SparkleIcon } from "./icons";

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
    <main className="flex-1 w-full max-w-4xl mx-auto px-4 md:px-8 py-8 md:py-12 flex flex-col justify-center gap-10 md:gap-12">
      {noticeBanner}

      <section className="flex flex-col items-center text-center gap-6">
        <div className="flex flex-col items-center gap-2 max-w-2xl">
          <span className="font-label text-[12px] font-medium leading-4 tracking-[0.015em] text-secondary">
            {BRAND_TAGLINE}
          </span>
          <h1 className="font-display text-[30px] leading-[36px] tracking-[-0.5px] md:text-[44px] md:leading-[50px] md:tracking-[-0.75px] font-medium text-on-surface text-balance">
            What are we creating today?
          </h1>
          <p className="font-body text-[15px] md:text-[16px] leading-6 text-on-surface-variant text-pretty max-w-[60ch]">
            {BRAND_STATEMENT} Describe a scene, product, or mood in plain language — your creative agent handles composition, lighting, and refinement.
          </p>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (canSubmit) onSubmit();
          }}
          className="w-full max-w-3xl rounded-[24px] bg-surface-container-lowest border border-outline-variant p-4 md:p-6 shadow-[0_8px_28px_-14px_rgba(27,28,26,0.14)] flex flex-col gap-4 text-left focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/40 transition-colors duration-120"
        >
          <label htmlFor="welcome-prompt" className="sr-only">
            Describe the visual you want to create
          </label>
          <textarea
            ref={textareaRef}
            id="welcome-prompt"
            rows={4}
            value={prompt}
            onChange={(event) => onPromptChange(event.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isSubmitting}
            placeholder="Describe a scene, product, or mood — e.g., a brushed brass lamp on warm travertine in soft morning sunlight…"
            className="w-full resize-none border-0 bg-transparent p-0 font-body text-[15px] md:text-[16px] leading-6 text-on-surface placeholder:text-on-surface-variant/80 focus:outline-none disabled:opacity-60 sm:min-h-[84px]"
          />

          <div className="flex flex-col gap-3 pt-3 border-t border-outline-variant/40">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className="flex flex-wrap items-center gap-1.5"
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
                      onClick={() =>
                        onSelectRatio(selected ? null : option.id)
                      }
                      className={
                        selected
                          ? "inline-flex items-center px-3.5 py-1.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-[12px] font-medium leading-4 transition-colors duration-120 cursor-pointer"
                          : "inline-flex items-center px-3.5 py-1.5 rounded-full bg-surface-container-lowest text-on-surface border border-outline-variant font-label text-[12px] font-medium leading-4 transition-colors duration-120 hover:bg-surface-container cursor-pointer"
                      }
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3 ml-auto">
                <span className="font-mono text-[12px] leading-4 text-on-surface-variant hidden sm:inline">
                  Press Enter
                </span>
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-primary text-on-primary font-label text-[14px] font-medium leading-5 transition-colors duration-120 hover:bg-primary-container disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <SparkleIcon className="w-[18px] h-[18px]" />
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

            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-on-surface-variant">
              <span className="font-body text-[12px] leading-4">
                Framing selection adds a preference to your description — exact output dimensions depend on the agent.
              </span>

              {mode === "mock" ? (
                <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-on-surface-variant">
                  <span>Demo scenario:</span>
                  <select
                    aria-label="Mock test scenario"
                    value={mockScenario}
                    onChange={(event) =>
                      onMockScenarioChange(event.target.value as MockScenario)
                    }
                    className="rounded-full bg-surface-container-low border border-outline-variant/80 px-2.5 py-1 text-[11px] font-mono text-on-surface focus:outline-none cursor-pointer"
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
          </div>
        </form>
      </section>

      <section className="flex flex-col gap-4" aria-label="Creative starter directions">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-title text-[15px] font-semibold leading-5 text-on-surface">
            Start from a creative direction
          </h2>
          <span className="font-label text-[12px] font-medium leading-4 text-on-surface-variant">
            Click any card to prefill
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {STARTER_DIRECTIONS.map((starter) => (
            <button
              key={starter.id}
              type="button"
              onClick={() => handleStarterClick(starter.prompt)}
              className="text-left h-full rounded-[16px] bg-surface-container-lowest border border-outline-variant/70 p-4 flex flex-col gap-2 transition-colors duration-120 hover:bg-surface-container-low hover:border-outline cursor-pointer"
            >
              {/* Local supplied reference asset */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={starter.imageSrc}
                alt={starter.imageAlt}
                className="w-full h-48 object-cover rounded-[12px] bg-surface-container-low"
              />
              <div className="flex flex-col gap-1 pt-1">
                <span className="font-label text-[12px] font-medium leading-4 text-secondary">
                  {starter.eyebrow}
                </span>
                <span className="font-title text-[15px] font-semibold leading-5 text-on-surface">
                  {starter.title}
                </span>
              </div>
              <p className="font-body text-[13px] leading-[18px] text-on-surface-variant text-pretty">
                {starter.summary}
              </p>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
