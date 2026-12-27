"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import type { AgentMode } from "@/lib/agent/config";
import type { MockScenario } from "@/lib/agent/types";
import {
  ASPECT_RATIO_OPTIONS,
  BRAND_STATEMENT,
  MOCK_SCENARIO_OPTIONS,
  STARTER_DIRECTIONS,
  type AspectRatioOption,
} from "@/lib/client/constants";
import { LandingSections } from "./landing-sections";
import { EditorialFooter } from "./editorial-footer";
import { ParticleAgent, type ParticleAgentState } from "./ui/particle-agent";
import { ScrollProgressRail } from "./ui/scroll-progress-rail";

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
  const [composerInView, setComposerInView] = useState(true);
  const [closingInView, setClosingInView] = useState(false);
  const [pendingOverwrite, setPendingOverwrite] = useState<string | null>(null);

  const figureAnchorRef = useRef<HTMLDivElement>(null);
  const composerFormRef = useRef<HTMLFormElement>(null);
  const keepDraftBtnRef = useRef<HTMLButtonElement>(null);
  const parallaxStageRef = useRef<HTMLDivElement>(null);
  const parallaxLeftRef = useRef<HTMLParagraphElement>(null);
  const parallaxRightRef = useRef<HTMLParagraphElement>(null);
  const parallaxComposerRef = useRef<HTMLElement>(null);

  // Strictly reflect real interaction/request state — never fabricate AI activity.
  const agentState: ParticleAgentState = isSubmitting
    ? "thinking"
    : promptFocused || prompt.trim().length > 0
      ? "listening"
      : "idle";

  // Always land at the top hero on refresh/mount (clear section #hashes and disable scroll restoration).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const prevRestoration =
      "scrollRestoration" in window.history
        ? window.history.scrollRestoration
        : null;
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    if (window.location.hash) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    const rafId = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    });
    return () => {
      cancelAnimationFrame(rafId);
      if (prevRestoration && "scrollRestoration" in window.history) {
        window.history.scrollRestoration = prevRestoration;
      }
    };
  }, []);

  // Subtle GPU-only hero scroll parallax (zero React re-renders, disabled for reduced motion).
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const y = Math.min(820, Math.max(0, window.scrollY));
      const t = y / 820;

      if (parallaxStageRef.current) {
        const shift = `translate3d(0, ${(-y * 0.14).toFixed(1)}px, 0)`;
        parallaxStageRef.current.style.transform = shift;
        // Keep the invisible anchor in the canvas coordinate space when
        // ResizeObserver measures the figure while the hero is offscreen.
        if (figureAnchorRef.current) figureAnchorRef.current.style.transform = shift;
        parallaxStageRef.current.style.opacity = `${Math.max(0.25, 1 - t * 0.85).toFixed(3)}`;
      }
      if (parallaxLeftRef.current) {
        parallaxLeftRef.current.style.transform = `translate3d(${(-y * 0.065).toFixed(1)}px, ${(-y * 0.04).toFixed(1)}px, 0)`;
        parallaxLeftRef.current.style.opacity = `${Math.max(0.15, 1 - t * 1.1).toFixed(3)}`;
      }
      if (parallaxRightRef.current) {
        parallaxRightRef.current.style.transform = `translate3d(${(y * 0.065).toFixed(1)}px, ${(-y * 0.04).toFixed(1)}px, 0)`;
        parallaxRightRef.current.style.opacity = `${Math.max(0.15, 1 - t * 1.1).toFixed(3)}`;
      }
      if (parallaxComposerRef.current) {
        parallaxComposerRef.current.style.transform = `translate3d(0, ${(-y * 0.035).toFixed(1)}px, 0)`;
      }
    };

    const schedule = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", schedule);
    };
  }, []);

  // Watch original composer and closing CTA/footer so the return shortcut stays out of their way.
  useEffect(() => {
    const form = composerFormRef.current;
    if (!form || typeof IntersectionObserver === "undefined") return;
    const composerObserver = new IntersectionObserver(
      ([entry]) => {
        setComposerInView(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.15 },
    );
    composerObserver.observe(form);

    const closing = document.getElementById("closing-cta");
    const closingObserver = closing
      ? new IntersectionObserver(
          (entries) => {
            // A fast scroll or resize can batch both entry and exit events.
            setClosingInView(Boolean(entries.at(-1)?.isIntersecting));
          },
          { threshold: 0 },
        )
      : null;
    if (closing && closingObserver) {
      closingObserver.observe(closing);
    }

    return () => {
      composerObserver.disconnect();
      closingObserver?.disconnect();
    };
  }, []);

  // Focus the safe action ("Keep draft") when overwrite confirmation opens, and close on Escape.
  useEffect(() => {
    if (pendingOverwrite === null) return;
    keepDraftBtnRef.current?.focus();
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setPendingOverwrite(null);
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [pendingOverwrite]);

  const returnToComposer = useCallback(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior = reduced ? "instant" : "smooth";
    const form = composerFormRef.current;
    // Short screens can put the composer below the fold at the top of the page.
    if (form && form.getBoundingClientRect().bottom + window.scrollY > window.innerHeight - 32) {
      form.scrollIntoView({ block: "center", behavior });
    } else {
      window.scrollTo({ top: 0, behavior });
    }
    textareaRef.current?.focus({ preventScroll: true });
  }, [textareaRef]);

  const applyPromptAndReturn = useCallback(
    (nextPrompt: string, shouldScroll: boolean) => {
      onPromptChange(nextPrompt);
      if (shouldScroll) {
        returnToComposer();
      } else {
        textareaRef.current?.focus();
      }
    },
    [onPromptChange, returnToComposer, textareaRef],
  );

  // Draft-safe prefill handler shared by hero starter pills, Creative Collection, and Use Cases.
  const requestPrefillPrompt = useCallback(
    (nextPrompt: string, shouldScroll = true) => {
      const currentTrimmed = prompt.trim();
      const nextTrimmed = nextPrompt.trim();
      if (currentTrimmed.length > 0 && currentTrimmed !== nextTrimmed) {
        setPendingOverwrite(nextPrompt);
        return;
      }
      applyPromptAndReturn(nextPrompt, shouldScroll);
    },
    [applyPromptAndReturn, prompt],
  );

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (canSubmit) {
        onSubmit();
      }
    }
  }

  const showFloatingShortcut =
    !composerInView &&
    !closingInView &&
    !noticeBanner &&
    pendingOverwrite === null;

  const mainContent = (
    <main className="relative flex-1 w-full flex flex-col overflow-x-clip">
      <ScrollProgressRail />

      <h1 className="sr-only">
        unrendered. — What are we creating today?
      </h1>

      {/* 1. Existing interactive hero — users can create immediately without scrolling */}
      <div className="relative w-full min-h-[calc(100svh-120px)] md:min-h-[calc(100svh-72px)] flex flex-col justify-center pb-8 md:pb-10 pt-2 md:pt-0">
        {/* Share the stage's top edge without joining the moving canvas layer. */}
        <div aria-hidden="true" className="relative h-0 pointer-events-none">
          <div className="hero-artwork absolute inset-x-0 mx-auto h-[244px] sm:h-[304px] md:h-[369px] lg:h-[417px]" />
        </div>

        {/* Full-viewport particle canvas (behind header & hero) so arrival dust never reveals a box edge */}
        <div
          ref={parallaxStageRef}
          className="absolute inset-x-0 -top-[104px] bottom-0 z-0 pointer-events-none will-change-[transform,opacity]"
        >
          <ParticleAgent
            state={agentState}
            followCursor={true}
            anchorRef={figureAnchorRef}
            className="absolute inset-0"
            slotClassName="h-[260px] sm:h-[320px] md:h-[395px] lg:h-[445px] w-full max-w-[580px] -mt-4"
          />
        </div>

        {/* Upper immersive stage: anchored bust slot + flanking editorial lines */}
        <section
          aria-label="Creative studio hero"
          className="relative z-10 w-full flex flex-col justify-center"
        >
          <div className="relative w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 2xl:px-20">
            <div className="relative w-full h-[260px] sm:h-[320px] md:h-[395px] lg:h-[445px] flex items-center justify-center">
              {/* Invisible anchor measuring exact bust position & scale inside the full-viewport canvas */}
              <div
                ref={figureAnchorRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto h-[77%] lg:h-[82%] w-full max-w-[580px]"
              />

              {/* Desktop flanking editorial typography */}
              <div className="relative z-10 hidden md:grid w-full grid-cols-[minmax(0,1fr)_minmax(280px,400px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_minmax(360px,440px)_minmax(0,1fr)] items-center gap-5 lg:gap-8 xl:gap-10 pointer-events-none">
                <p
                  ref={parallaxLeftRef}
                  className="font-display text-[24px] lg:text-[32px] xl:text-[38px] 2xl:text-[44px] leading-[1.1] tracking-[-0.03em] font-medium text-hero-ink justify-self-end text-right lg:text-left lg:justify-self-start lg:pl-4 xl:pl-6 2xl:pl-12 will-change-[transform,opacity]"
                >
                  <span className="block whitespace-nowrap">Imagined by you.</span>
                  <span className="block whitespace-nowrap text-hero-ink/75">Rendered by AI.</span>
                </p>

                <div aria-hidden="true" />

                <p
                  ref={parallaxRightRef}
                  className="font-display text-[24px] lg:text-[32px] xl:text-[38px] 2xl:text-[44px] leading-[1.1] tracking-[-0.03em] font-medium text-hero-ink max-w-[12ch] justify-self-start lg:justify-self-end text-left lg:text-right lg:pr-4 xl:pr-6 2xl:pr-12 will-change-[transform,opacity]"
                >
                  {BRAND_STATEMENT}
                </p>
              </div>
            </div>

            {/* Mobile compact vertical statement stack */}
            <div className="relative z-10 md:hidden flex flex-col items-center text-center gap-1 -mt-4 mb-4 px-2">
              <p className="font-display text-[20px] leading-[1.2] tracking-[-0.02em] font-medium text-hero-ink">
                {BRAND_STATEMENT}
              </p>
              <p className="font-body text-[13px] leading-5 text-hero-ink/80">
                Imagined by you. Rendered by AI.
              </p>
            </div>
          </div>
        </section>

        {/* Composer anchored right beneath the dissolving figure so the agent reads as the figure itself */}
        <section
          ref={parallaxComposerRef}
          className="relative z-20 w-full max-w-[720px] mx-auto px-4 sm:px-6 md:-mt-[26px] lg:-mt-[28px] flex flex-col gap-3.5 will-change-transform"
        >
          {noticeBanner ? (
            <div className="w-full">{noticeBanner}</div>
          ) : null}

          <form
            id="welcome-composer"
            ref={composerFormRef}
            onSubmit={(event) => {
              event.preventDefault();
              if (canSubmit) onSubmit();
            }}
            className="w-full rounded-[32px] bg-hero-surface border border-hero-border px-6 py-4 sm:px-7 sm:py-4.5 shadow-[0_14px_38px_-26px_rgba(53,61,106,0.2)] flex items-end justify-between gap-4 text-left transition-colors duration-150 focus-within:border-hero-active focus-within:ring-2 focus-within:ring-hero-active/30 scroll-mt-10"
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
                onClick={() => requestPrefillPrompt(starter.prompt, false)}
                title={starter.summary}
                className="inline-flex items-center min-h-[34px] px-3.5 py-1.5 rounded-full bg-hero-surface-secondary/85 border border-hero-border font-body text-[12.5px] leading-4 text-hero-ink transition-colors duration-150 hover:bg-hero-surface-secondary-hover focus-visible:outline-hero-active cursor-pointer"
              >
                {starter.title}
              </button>
            ))}
          </div>

          {mode === "mock" ? (
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center">
              <span
                role="status"
                className="font-mono text-[11px] leading-4 text-hero-ink/80"
              >
                Demo mode · Simulated output · No credits used
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-hero-ink/35">
                ·
              </span>
              <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-hero-ink/85 shrink-0">
                <span>Scenario:</span>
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
            </div>
          ) : null}
        </section>
      </div>

      <LandingSections
        onSelectPrompt={(nextPrompt) => requestPrefillPrompt(nextPrompt, true)}
      />
    </main>
  );

  return (
    <>
      {mainContent}
      <EditorialFooter onCreate={returnToComposer} />

      {/* Compact floating shortcut — appears ONLY when original composer & closing CTA are out of view */}
      <button
        type="button"
        onClick={returnToComposer}
        data-testid="floating-create-shortcut"
        tabIndex={showFloatingShortcut ? 0 : -1}
        aria-hidden={!showFloatingShortcut}
        className={`fixed bottom-5 right-5 z-30 inline-flex items-center justify-center min-h-[42px] px-5 py-2.5 rounded-full bg-hero-accent text-white font-label text-[13px] font-medium leading-4 shadow-[0_12px_28px_-10px_rgba(53,61,106,0.45)] transition-[opacity,transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-hero-accent-hover focus-visible:outline-hero-active whitespace-nowrap ${
          showFloatingShortcut
            ? "opacity-100 translate-y-0 pointer-events-auto cursor-pointer"
            : "opacity-0 translate-y-3 pointer-events-none"
        }`}
      >
        Create a visual
      </button>

      {/* Accessible draft-overwrite confirmation dialog */}
      {pendingOverwrite !== null ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="overwrite-draft-title"
          aria-describedby="overwrite-draft-desc"
          className="fixed inset-0 z-50 flex items-center justify-center bg-hero-ink/35 backdrop-blur-[2px] p-4"
        >
          <div className="w-full max-w-[460px] rounded-[24px] bg-hero-bg border border-hero-border p-6 shadow-[0_24px_60px_-24px_rgba(53,61,106,0.4)] flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <h2
                id="overwrite-draft-title"
                className="font-display text-[22px] leading-7 font-medium text-hero-ink"
              >
                Replace your current draft?
              </h2>
              <p
                id="overwrite-draft-desc"
                className="font-body text-[13.5px] leading-5 text-hero-ink/80"
              >
                You already have an unsent description in the composer. Choose whether to keep it or replace it with this creative direction.
              </p>
            </div>

            <div className="flex flex-col gap-2 rounded-[14px] bg-hero-surface border border-hero-border p-3.5 text-[12.5px] leading-[18px]">
              <div>
                <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-hero-ink/75 block mb-0.5">
                  Current draft
                </span>
                <p className="font-body text-hero-ink line-clamp-2">
                  {prompt.trim()}
                </p>
              </div>
              <div className="pt-2 border-t border-hero-border">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-hero-accent block mb-0.5">
                  New direction
                </span>
                <p className="font-body text-hero-ink line-clamp-2">
                  {pendingOverwrite.trim()}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                ref={keepDraftBtnRef}
                type="button"
                onClick={() => setPendingOverwrite(null)}
                className="inline-flex items-center justify-center min-h-[38px] px-4 py-1.5 rounded-full bg-hero-surface-secondary text-hero-ink border border-hero-border font-label text-[13px] font-medium transition-colors duration-150 hover:bg-hero-surface-secondary-hover focus-visible:outline-hero-active cursor-pointer"
              >
                Keep draft
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen = pendingOverwrite;
                  setPendingOverwrite(null);
                  applyPromptAndReturn(chosen, true);
                }}
                className="inline-flex items-center justify-center min-h-[38px] px-4 py-1.5 rounded-full bg-hero-accent text-white font-label text-[13px] font-medium transition-colors duration-150 hover:bg-hero-accent-hover focus-visible:outline-hero-active cursor-pointer"
              >
                Replace draft
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
