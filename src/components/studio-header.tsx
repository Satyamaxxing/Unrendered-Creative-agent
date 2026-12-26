"use client";

import type { AgentMode } from "@/lib/agent/config";
import { BRAND_NAME } from "@/lib/client/constants";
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
}

export function StudioHeader({
  mode,
  liveVerified,
  onNewSession,
  disableNewSession = false,
  authEnabled = false,
  onSignOut,
  disableSignOut = false,
}: StudioHeaderProps) {
  const isMock = mode !== "live";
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
    <header className="w-full border-b border-outline-variant/50 bg-surface">
      <div className="max-w-6xl mx-auto px-4 md:px-8 py-3 md:py-4 flex flex-wrap items-center justify-between gap-2.5 md:gap-3">
        <button
          type="button"
          onClick={onNewSession}
          disabled={disableNewSession}
          className="flex items-center gap-2 text-on-surface rounded-sm transition-opacity duration-150 hover:opacity-85 disabled:opacity-60 cursor-pointer"
        >
          <UnrenderedMark className="h-[22px] w-auto shrink-0" />
          <span className="font-headline text-[19px] leading-6 font-medium tracking-[-0.02em] text-on-surface">
            {BRAND_NAME.replace(/\.$/, "")}
            <span className="text-primary">.</span>
          </span>
        </button>

        <span
          role="status"
          data-testid="mode-indicator"
          title={bannerTitle}
          className={
            isMock
              ? "order-3 sm:order-2 sm:ml-auto inline-flex items-center justify-center w-full sm:w-auto px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant/70 font-mono text-[11px] leading-4 text-on-surface-variant"
              : "order-3 sm:order-2 sm:ml-auto inline-flex items-center justify-center w-full sm:w-auto px-3 py-1 rounded-full bg-success-container/70 border border-success/25 font-mono text-[11px] leading-4 text-on-success-container"
          }
        >
          {bannerText}
        </span>

        <div className="order-2 sm:order-3 flex items-center gap-2">
          <button
            type="button"
            onClick={onNewSession}
            disabled={disableNewSession}
            className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-full bg-surface-container-low text-on-surface border border-outline-variant font-label text-[12px] font-medium leading-4 tracking-[0.01em] transition-colors duration-120 hover:bg-surface-container disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>New session</span>
          </button>
          {authEnabled && onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={disableSignOut}
              className="inline-flex items-center justify-center px-3.5 py-2 rounded-full bg-transparent text-on-surface-variant border border-outline-variant/80 font-label text-[12px] font-medium leading-4 tracking-[0.01em] transition-colors duration-120 hover:bg-surface-container hover:text-on-surface disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Sign out
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
