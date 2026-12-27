"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  BRAND_NAME,
  BRAND_STATEMENT,
  BRAND_TAGLINE,
} from "@/lib/client/constants";
import { EyeIcon, EyeOffIcon, UnrenderedMark } from "./icons";
import { ParticleAgent, type ParticleAgentState } from "./ui/particle-agent";

export function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const figureAnchorRef = useRef<HTMLDivElement>(null);

  const agentState: ParticleAgentState = submitting
    ? "thinking"
    : focusedField || username.trim().length > 0 || password.length > 0
      ? "listening"
      : "idle";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (!username.trim() || !password) {
      setErrorMessage("Enter both your username and password.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ username: username.trim(), password }),
      });

      if (!response.ok) {
        let message = "Unable to sign in. Check your credentials and try again.";
        try {
          const data = (await response.json()) as {
            error?: { message?: string };
          };
          if (data.error?.message) {
            message = data.error.message;
          }
        } catch {
          // Keep generic safe fallback.
        }
        setErrorMessage(message);
        setPassword("");
        return;
      }

      // Full navigation ensures Server Components re-evaluate the new HttpOnly cookie.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } catch {
      setErrorMessage("Connection interrupted while signing in. Please retry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-svh flex flex-col justify-between bg-hero-bg text-hero-ink overflow-x-clip">
      {/* Full-viewport ambient particle layer — seamlessly unified with the studio hero */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <ParticleAgent
          state={agentState}
          followCursor={true}
          anchorRef={figureAnchorRef}
          className="absolute inset-0"
          slotClassName="h-[220px] lg:h-[380px] w-full max-w-[460px]"
        />
      </div>

      {/* Matching editorial top header with hairline border */}
      <header className="relative z-20 w-full border-b border-hero-ink/15 bg-transparent">
        <div className="w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 py-3.5 sm:py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 sm:gap-2.5">
            <UnrenderedMark className="h-[30px] sm:h-[36px] w-auto shrink-0" />
            <span className="font-headline text-[21px] sm:text-[25px] leading-7 font-medium tracking-[-0.025em] text-hero-ink">
              {BRAND_NAME.replace(/\.$/, "")}
              <span className="text-hero-active">.</span>
            </span>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-hero-ink/75">
            Private preview
          </span>
        </div>
      </header>

      {/* Main editorial split: particle presence on left, warm parchment card on right */}
      <main className="relative z-10 flex-1 w-full max-w-[1440px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 py-8 sm:py-12 lg:py-10 grid grid-cols-1 lg:grid-cols-[minmax(0,1.08fr)_minmax(360px,440px)] items-center gap-6 lg:gap-14">
        {/* Brand showcase + particle bust anchor */}
        <section
          aria-label="unrendered. introduction"
          className="flex flex-col items-center lg:items-start text-center lg:text-left"
        >
          <div
            ref={figureAnchorRef}
            aria-hidden="true"
            className="pointer-events-none h-[200px] sm:h-[235px] lg:h-[340px] xl:h-[370px] w-full max-w-[420px] lg:max-w-[480px] mx-auto lg:mx-0"
          />

          <div className="flex flex-col gap-2 -mt-5 sm:-mt-6 lg:-mt-7 max-w-[26ch] lg:max-w-none lg:pl-4">
            <p className="font-display text-[28px] sm:text-[34px] lg:text-[40px] xl:text-[44px] leading-[1.1] tracking-[-0.03em] font-medium text-hero-ink text-balance">
              {BRAND_STATEMENT}
            </p>
            <p className="font-body text-[14px] sm:text-[15px] leading-6 text-hero-ink/75">
              {BRAND_TAGLINE}
            </p>
          </div>
        </section>

        {/* Reviewer sign-in surface */}
        <section
          aria-labelledby="login-heading"
          className="w-full max-w-[440px] mx-auto lg:mx-0 lg:justify-self-end rounded-[28px] bg-hero-surface/95 backdrop-blur-[2px] border border-hero-border p-7 sm:p-9 shadow-[0_22px_56px_-28px_rgba(53,61,106,0.3)] flex flex-col gap-6"
        >
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-hero-accent">
              Reviewer access
            </span>
            <h1
              id="login-heading"
              className="font-display text-[30px] sm:text-[34px] leading-[1.12] tracking-[-0.025em] font-medium text-hero-ink"
            >
              Sign in to the studio.
            </h1>
            <p className="font-body text-[13.5px] leading-[21px] text-hero-ink/80 text-pretty pt-0.5">
              Enter your assigned reviewer credentials to continue to{" "}
              {BRAND_NAME}
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-4"
            noValidate
          >
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reviewer-username"
                className="font-label text-[12.5px] font-medium text-hero-ink"
              >
                Username
              </label>
              <input
                id="reviewer-username"
                name="username"
                type="text"
                autoComplete="username"
                required
                disabled={submitting}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                onFocus={() => setFocusedField(true)}
                onBlur={() => setFocusedField(false)}
                placeholder="Enter username"
                className="w-full min-h-[46px] rounded-[14px] bg-hero-bg border border-hero-border px-4 py-2.5 font-body text-[14.5px] text-hero-ink placeholder:text-hero-ink/45 transition-colors duration-150 focus:outline-none focus:border-hero-active focus:ring-2 focus:ring-hero-active/25 disabled:opacity-60"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reviewer-password"
                className="font-label text-[12.5px] font-medium text-hero-ink"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="reviewer-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  disabled={submitting}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onFocus={() => setFocusedField(true)}
                  onBlur={() => setFocusedField(false)}
                  placeholder="Enter password"
                  className="w-full min-h-[46px] rounded-[14px] bg-hero-bg border border-hero-border pl-4 pr-11 py-2.5 font-body text-[14.5px] text-hero-ink placeholder:text-hero-ink/45 transition-colors duration-150 focus:outline-none focus:border-hero-active focus:ring-2 focus:ring-hero-active/25 disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 rounded-full text-hero-ink/65 transition-colors duration-150 hover:text-hero-ink hover:bg-hero-surface-secondary/70 focus-visible:outline-hero-active cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOffIcon className="w-4 h-4" />
                  ) : (
                    <EyeIcon className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {errorMessage ? (
              <p
                role="alert"
                className="rounded-[12px] bg-hero-accent/10 border border-hero-accent/30 px-3.5 py-2.5 font-body text-[13px] leading-[19px] text-hero-accent"
              >
                {errorMessage}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="mt-1.5 w-full min-h-[48px] inline-flex items-center justify-center px-6 py-3 rounded-full bg-hero-accent text-white font-label text-[14.5px] font-medium leading-5 transition-colors duration-150 hover:bg-hero-accent-hover focus-visible:outline-hero-active disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="pt-2 border-t border-hero-border font-mono text-[11px] leading-4 text-hero-ink/70 text-center">
            Signed HttpOnly cookie · Sessions expire after 8 hours
          </p>
        </section>
      </main>

      <footer className="relative z-10 w-full border-t border-hero-border bg-transparent">
        <div className="w-full max-w-[1920px] mx-auto px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <span className="font-body text-[12.5px] text-hero-ink/75">
            {BRAND_TAGLINE}
          </span>
          <span className="font-mono text-[11px] text-hero-ink/70">
            Powered by fal Agent SDK
          </span>
        </div>
      </footer>
    </div>
  );
}
