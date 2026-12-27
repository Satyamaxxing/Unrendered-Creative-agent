"use client";

import { useEffect, useRef, useState } from "react";
import type { AgentMode } from "@/lib/agent/config";
import type { MockScenario } from "@/lib/agent/types";
import { BRAND_NAME, MOCK_SCENARIO_OPTIONS } from "@/lib/client/constants";
import { HERO_NAV_ANCHORS } from "@/lib/client/landing-content";
import { formatModeBanner } from "@/lib/client/studio-logic";
import { PlusIcon, SlidersIcon, UnrenderedMark, UserIcon } from "./icons";

type OpenMenu = "mode" | "status" | "account" | null;

interface StudioHeaderProps {
  mode: AgentMode | null;
  liveVerified: boolean;
  sessionReady?: boolean;
  mockScenario?: MockScenario;
  onMockScenarioChange?: (scenario: MockScenario) => void;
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
  sessionReady = false,
  mockScenario = "happy",
  onMockScenarioChange,
  onNewSession,
  disableNewSession = false,
  authEnabled = false,
  onSignOut,
  disableSignOut = false,
  variant = "default",
}: StudioHeaderProps) {
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  const isMock = mode !== "live";
  const isHero = variant === "hero";
  const isConnected = sessionReady && mode !== null;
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

  useEffect(() => {
    if (!openMenu) return;

    function handlePointerDown(event: PointerEvent) {
      const boundary = openMenu === "account" ? accountRef.current : actionsRef.current;
      if (boundary && !boundary.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (openMenu === "account" && accountRef.current?.contains(document.activeElement)) {
          accountButtonRef.current?.focus();
        }
        setOpenMenu(null);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  function toggleMenu(menu: Exclude<OpenMenu, null>) {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  }

  return (
    <header
      id={isHero ? "top" : undefined}
      className={
        isHero
          ? "relative z-30 w-full bg-transparent border-b border-hero-ink/15"
          : "w-full border-b border-outline-variant/50 bg-surface"
      }
    >
      <div
        className={
          isHero
            ? "w-full max-w-[1920px] mx-auto px-4 sm:px-8 md:px-10 lg:px-10 xl:px-12 2xl:px-20 py-3 sm:py-3.5 flex flex-wrap items-center justify-between gap-2 md:gap-3"
            : "max-w-6xl mx-auto px-4 md:px-8 py-3 md:py-4 flex flex-wrap items-center justify-between gap-2.5 md:gap-3"
        }
      >
        <button
          type="button"
          onClick={onNewSession}
          disabled={disableNewSession}
          className={
            isHero
              ? "flex items-center gap-2 sm:gap-2.5 text-hero-ink rounded-sm transition-opacity duration-150 hover:opacity-80 focus-visible:outline-hero-active disabled:opacity-60 cursor-pointer shrink-0"
              : "flex items-center gap-2 text-on-surface rounded-sm transition-opacity duration-150 hover:opacity-85 disabled:opacity-60 cursor-pointer"
          }
        >
          <UnrenderedMark
            className={
              isHero
                ? "h-[26px] sm:h-[38px] w-auto shrink-0"
                : "h-[28px] w-auto shrink-0"
            }
          />
          <span
            className={
              isHero
                ? "font-headline text-[19px] sm:text-[26px] leading-7 font-medium tracking-[-0.025em] text-hero-ink"
                : "font-headline text-[20px] leading-6 font-medium tracking-[-0.02em] text-on-surface"
            }
          >
            {BRAND_NAME.replace(/\.$/, "")}
            <span className={isHero ? "text-hero-active" : "text-primary"}>
              .
            </span>
          </span>
        </button>

        {isHero ? (
          <>
            <nav
              aria-label="Page sections"
              className="hidden lg:flex items-center gap-5 xl:gap-7 ml-4 xl:ml-8"
            >
              {HERO_NAV_ANCHORS.map((link) => (
                <a
                  key={link.id}
                  href={link.href}
                  className="font-label text-[14px] xl:text-[15px] font-medium leading-5 text-hero-ink/85 transition-colors duration-150 hover:text-hero-ink focus-visible:outline-hero-active rounded-sm whitespace-nowrap"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div
              ref={actionsRef}
              className="relative flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-1.5 sm:gap-2.5 w-full sm:w-auto sm:ml-auto"
            >
              {/* Studio Mode control & honest read-only/mock popover */}
              <div className="relative">
                <button
                  type="button"
                  data-testid="mode-indicator"
                  aria-expanded={openMenu === "mode"}
                  aria-controls="studio-mode-popover"
                  title={bannerTitle}
                  onClick={() => toggleMenu("mode")}
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-full border font-label text-[11.5px] sm:text-[13px] font-medium leading-4 transition-colors duration-150 focus-visible:outline-hero-active cursor-pointer whitespace-nowrap ${
                    openMenu === "mode"
                      ? "bg-hero-surface-secondary-hover border-hero-ink/25 text-hero-ink"
                      : "bg-hero-surface border-hero-border text-hero-ink/90 hover:bg-hero-surface-secondary"
                  }`}
                >
                  <SlidersIcon className="w-3.5 h-3.5 text-hero-ink/80 shrink-0" />
                  <span>Studio Mode</span>
                </button>

                {openMenu === "mode" ? (
                  <div
                    id="studio-mode-popover"
                    role="dialog"
                    aria-label="Studio mode details"
                    className="absolute left-0 sm:left-auto sm:right-0 mt-2.5 w-[min(280px,calc(100vw-32px))] rounded-[18px] bg-hero-bg border border-hero-border p-4 shadow-[0_18px_44px_-18px_rgba(53,61,106,0.32)] flex flex-col gap-3 z-40"
                  >
                    <div className="flex flex-col gap-1">
                      <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-hero-accent">
                        Runtime mode
                      </span>
                      <p className="font-title text-[14.5px] font-medium text-hero-ink">
                        {mode === null
                          ? "Connecting to studio…"
                          : mode === "live"
                            ? "Live mode · fal Agent SDK"
                            : "Demo mode · Simulated output"}
                      </p>
                      <p className="font-body text-[12px] leading-[18px] text-hero-ink/80">
                        {mode === "live"
                          ? "Configured server-side. Every generation proposes its model for review before execution."
                          : "Simulated responses only; no fal API calls or credits are used. Mode is set server-side."}
                      </p>
                    </div>

                    {mode === "mock" && onMockScenarioChange ? (
                      <label className="pt-2.5 border-t border-hero-border flex flex-col gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.06em] text-hero-ink/75">
                        <span>Demo scenario</span>
                        <select
                          aria-label="Header mock test scenario"
                          value={mockScenario}
                          onChange={(event) =>
                            onMockScenarioChange(
                              event.target.value as MockScenario,
                            )
                          }
                          className="w-full rounded-[10px] bg-hero-surface border border-hero-border px-2.5 py-2 text-[12px] font-body normal-case tracking-normal text-hero-ink focus-visible:outline-hero-active cursor-pointer"
                        >
                          {MOCK_SCENARIO_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <div className="pt-2.5 border-t border-hero-border flex items-center justify-between gap-2 text-[12px]">
                        <span className="font-body text-hero-ink/80">
                          Review gate: Required
                        </span>
                        <a
                          href="#models"
                          onClick={() => setOpenMenu(null)}
                          className="font-label font-medium text-hero-accent hover:underline whitespace-nowrap"
                        >
                          6 models →
                        </a>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Agent Status control & truthful runtime popover */}
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={openMenu === "status"}
                  aria-controls="agent-status-popover"
                  onClick={() => toggleMenu("status")}
                  className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-full border font-label text-[11.5px] sm:text-[13px] font-medium leading-4 transition-colors duration-150 focus-visible:outline-hero-active cursor-pointer whitespace-nowrap ${
                    openMenu === "status"
                      ? "bg-hero-surface-secondary-hover border-hero-ink/25 text-hero-ink"
                      : "bg-hero-bg border-hero-border text-hero-ink/90 hover:bg-hero-surface"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`relative flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-full ${
                      isConnected ? "bg-[#336070]/20" : "bg-hero-active/20"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isConnected
                          ? "bg-[#336070]"
                          : "bg-hero-active animate-pulse motion-reduce:animate-none"
                      }`}
                    />
                  </span>
                  <span>Agent Status</span>
                </button>

                {openMenu === "status" ? (
                  <div
                    id="agent-status-popover"
                    role="dialog"
                    aria-label="Agent status details"
                    className="absolute left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-0 mt-2.5 w-[min(280px,calc(100vw-32px))] rounded-[18px] bg-hero-bg border border-hero-border p-4 shadow-[0_18px_44px_-18px_rgba(53,61,106,0.32)] flex flex-col gap-3 z-40"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-hero-accent">
                        Current status
                      </span>
                      <p className="font-title text-[14.5px] font-medium text-hero-ink">
                        {isConnected ? "Ready" : "Connecting…"}
                      </p>
                    </div>

                    <dl className="pt-2.5 border-t border-hero-border flex flex-col gap-2 text-[12px] leading-[17px]">
                      <div className="flex items-start justify-between gap-3">
                        <dt className="font-body text-hero-ink/70">Provider</dt>
                        <dd className="font-mono text-[11px] text-hero-ink text-right">
                          {mode === "live"
                            ? "fal Agent SDK"
                            : mode === "mock"
                              ? "Mock gateway"
                              : "Checking…"}
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="font-body text-hero-ink/70">
                          Approval gate
                        </dt>
                        <dd className="font-mono text-[11px] text-hero-ink text-right">
                          Per request
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="font-body text-hero-ink/70">
                          Live check
                        </dt>
                        <dd className="font-mono text-[11px] text-hero-ink text-right">
                          {mode === "live" && liveVerified
                            ? "Verified (flux/schnell)"
                            : mode === "mock"
                              ? "Simulated only"
                              : "Pending"}
                        </dd>
                      </div>
                    </dl>
                  </div>
                ) : null}
              </div>

              {/* Primary + New session pill */}
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onNewSession();
                }}
                disabled={disableNewSession}
                className="inline-flex items-center justify-center gap-1 sm:gap-1.5 min-h-[34px] sm:min-h-[36px] px-3 sm:px-4 py-1 sm:py-1.5 rounded-full bg-hero-accent text-white font-label text-[11.5px] sm:text-[13px] font-medium leading-4 tracking-[0.01em] transition-colors duration-150 hover:bg-hero-accent-hover focus-visible:outline-hero-active disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                <span>New session</span>
              </button>

              {/* Circular account avatar button & popover */}
              <div className="relative" ref={accountRef} onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setOpenMenu(menu => menu === "account" ? null : menu);
              }}>
                <button
                  type="button"
                  ref={accountButtonRef}
                  aria-label="Account and session menu"
                  aria-expanded={openMenu === "account"}
                  aria-controls="account-menu-popover"
                  onClick={() => toggleMenu("account")}
                  className={`inline-flex items-center justify-center h-[34px] w-[34px] sm:h-[36px] sm:w-[36px] rounded-full border transition-colors duration-150 focus-visible:outline-hero-active cursor-pointer shrink-0 ${
                    openMenu === "account"
                      ? "bg-hero-surface-secondary-hover border-hero-ink/30 text-hero-ink"
                      : "bg-hero-surface-secondary border-hero-border text-hero-ink hover:bg-hero-surface-secondary-hover"
                  }`}
                >
                  <UserIcon className="w-[18px] h-[18px]" />
                </button>

                {openMenu === "account" ? (
                  <div
                    id="account-menu-popover"
                    className="fixed inset-x-4 mt-2.5 sm:absolute sm:inset-x-auto sm:right-0 sm:w-[240px] rounded-[18px] bg-hero-bg border border-hero-border p-3 shadow-[0_18px_44px_-18px_rgba(53,61,106,0.32)] flex flex-col gap-2 z-40"
                  >
                    <div className="flex items-center gap-3 px-2 py-2">
                      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-hero-surface-secondary text-hero-ink">
                        <UserIcon className="size-[18px]" />
                      </span>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-title text-[15px] font-medium text-hero-ink">
                          {authEnabled ? "Reviewer" : "Local session"}
                        </span>
                        <span className="font-body text-[12px] leading-4 text-hero-ink/75">
                          {authEnabled ? "Private studio access" : "Local preview"}
                        </span>
                      </div>
                    </div>

                    {authEnabled && onSignOut ? (
                      <div className="border-t border-hero-border pt-2">
                        <button
                          type="button"
                          disabled={disableSignOut}
                          onClick={() => {
                            setOpenMenu(null);
                            onSignOut();
                          }}
                          className="flex w-full items-center gap-2 text-left px-2.5 py-2 rounded-[10px] font-label text-[13px] font-medium text-hero-accent transition-colors duration-150 hover:bg-hero-surface-secondary focus-visible:outline-hero-active disabled:opacity-50 cursor-pointer"
                        >
                          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M10 4H5v16h5m4-12 4 4-4 4m4-4H9" />
                          </svg>
                          {disableSignOut ? "Signing out…" : "Sign out"}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </>
        ) : (
          <>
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
          </>
        )}
      </div>
    </header>
  );
}
