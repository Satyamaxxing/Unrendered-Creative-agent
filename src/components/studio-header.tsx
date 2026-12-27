"use client";

import type { AgentMode } from "@/lib/agent/config";
import { BRAND_NAME } from "@/lib/client/constants";
import { HERO_NAV_ANCHORS } from "@/lib/client/landing-content";
import { formatModeBanner } from "@/lib/client/studio-logic";
import { PlusIcon, UnrenderedMark } from "./icons";

interface StudioHeaderProps {
  mode: AgentMode | null;
  liveVerified: boolean;
  onNewSession: () => void;
  disableNewSession?: boolean;
  authEnabled?: boolean;
  onSignOut?: () => void;
  disableSignOut?: boolean;
  variant?: "default" | "hero";
}

export function StudioHeader({
  mode,
  liveVerified,
  onNewSession,
  disableNewSession = false,
  authEnabled = false,
  onSignOut,
  disableSignOut = false,
  variant = "default",
}: StudioHeaderProps) {
  const isMock = mode !== "live";
  const isHero = variant === "hero";
  const bannerText =
    mode === null
      ? "Connecting to studio…"
      : formatModeBanner(mode, liveVerified);
  const bannerTitle =
    mode === "live"
      ? liveVerified
        ? "Connected to fal Agent API. One Turn 1 smoke test succeeded (fal-ai/flux/schnell); approvals are checked per request."
        : "Connected to fal Agent API."
      : "Simulated responses only; no fal API calls or credits used.";

  return (
    <header
      className={
        isHero
          ? "relative z-20 w-full bg-transparent"
          : "w-full border-b border-outline-variant/50 bg-surface"
      }
    >
      <div
        className={
          isHero
            ? "w-full max-w-[1920px] mx-auto px-4 sm:px-8 md:px-10 lg:px-12 xl:px-16 2xl:px-20 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-2 md:gap-4"
            : "max-w-6xl mx-auto px-4 md:px-8 py-3 md:py-4 flex flex-wrap items-center justify-between gap-2.5 md:gap-3"
        }
      >
        <button
          type="button"
          onClick={onNewSession}
          disabled={disableNewSession}
          className={
            isHero
              ? "flex items-center gap-1.5 sm:gap-2 text-hero-ink rounded-sm transition-opacity duration-150 hover:opacity-80 focus-visible:outline-hero-active disabled:opacity-60 cursor-pointer shrink-0"
              : "flex items-center gap-2 text-on-surface rounded-sm transition-opacity duration-150 hover:opacity-85 disabled:opacity-60 cursor-pointer"
          }
        >
          <UnrenderedMark className={isHero ? "h-[19px] sm:h-[20px] w-auto shrink-0" : "h-[22px] w-auto shrink-0"} />
          <span
            className={
              isHero
                ? "font-headline text-[18px] sm:text-[19px] leading-6 font-medium tracking-[-0.025em] text-hero-ink"
                : "font-headline text-[19px] leading-6 font-medium tracking-[-0.02em] text-on-surface"
            }
          >
            {BRAND_NAME.replace(/\.$/, "")}
            <span className={isHero ? "text-hero-active" : "text-primary"}>.</span>
          </span>
        </button>

        {isHero ? (
          <nav
            aria-label="Page sections"
            className="hidden lg:flex items-center gap-6 ml-6"
          >
            {HERO_NAV_ANCHORS.map((link) => (
              <a
                key={link.id}
                href={link.href}
                className="font-label text-[12.5px] font-medium leading-4 text-hero-ink/80 transition-colors duration-150 hover:text-hero-ink focus-visible:outline-hero-active rounded-sm whitespace-nowrap"
              >
                {link.label}
              </a>
            ))}
          </nav>
        ) : null}

        <span
          role="status"
          data-testid="mode-indicator"
          title={bannerTitle}
          className={
            isHero
              ? isMock
                ? "order-3 sm:order-2 sm:ml-auto inline-flex items-center justify-center w-full sm:w-auto px-2.5 py-0.5 sm:py-1 rounded-full bg-hero-surface-secondary/85 border border-hero-border font-mono text-[10.5px] sm:text-[11px] leading-4 text-hero-ink/90"
                : "order-3 sm:order-2 sm:ml-auto inline-flex items-center justify-center w-full sm:w-auto px-2.5 py-0.5 sm:py-1 rounded-full bg-hero-surface-secondary border border-hero-ink/20 font-mono text-[10.5px] sm:text-[11px] leading-4 text-hero-ink"
              : isMock
                ? "order-3 sm:order-2 sm:ml-auto inline-flex items-center justify-center w-full sm:w-auto px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant/70 font-mono text-[11px] leading-4 text-on-surface-variant"
                : "order-3 sm:order-2 sm:ml-auto inline-flex items-center justify-center w-full sm:w-auto px-3 py-1 rounded-full bg-success-container/70 border border-success/25 font-mono text-[11px] leading-4 text-on-success-container"
          }
        >
          {bannerText}
        </span>

        <div className={isHero ? "order-2 sm:order-3 flex items-center gap-1.5 sm:gap-2 shrink-0" : "order-2 sm:order-3 flex items-center gap-2"}>
          <button
            type="button"
            onClick={onNewSession}
            disabled={disableNewSession}
            className={
              isHero
                ? "inline-flex items-center justify-center gap-1 sm:gap-1.5 min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-full bg-hero-surface-secondary/90 text-hero-ink border border-hero-border font-label text-[11.5px] sm:text-[12px] font-medium leading-4 tracking-[0.01em] transition-colors duration-150 hover:bg-hero-surface-secondary-hover focus-visible:outline-hero-active disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                : "inline-flex items-center justify-center gap-1 px-4 py-2 rounded-full bg-surface-container-low text-on-surface border border-outline-variant font-label text-[12px] font-medium leading-4 tracking-[0.01em] transition-colors duration-120 hover:bg-surface-container disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            }
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>New session</span>
          </button>
          {authEnabled && onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={disableSignOut}
              className={
                isHero
                  ? "inline-flex items-center justify-center min-h-[34px] sm:min-h-[36px] px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-full bg-transparent text-hero-ink/85 font-label text-[11.5px] sm:text-[12px] font-medium leading-4 tracking-[0.01em] transition-colors duration-150 hover:text-hero-ink hover:bg-hero-surface-secondary/50 focus-visible:outline-hero-active disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                  : "inline-flex items-center justify-center px-3.5 py-2 rounded-full bg-transparent text-on-surface-variant border border-outline-variant/80 font-label text-[12px] font-medium leading-4 tracking-[0.01em] transition-colors duration-120 hover:bg-surface-container hover:text-on-surface disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              }
            >
              Sign out
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
