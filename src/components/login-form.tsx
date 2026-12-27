"use client";

import { useState, type FormEvent } from "react";
import { BRAND_NAME } from "@/lib/client/constants";
import { EyeIcon, EyeOffIcon, UnrenderedMark } from "./icons";

export function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
    <main className="min-h-svh w-full flex flex-col items-center justify-center bg-hero-bg text-hero-ink px-5 py-12">
      <div className="w-full max-w-[380px] flex flex-col items-center">
        {/* Centered brand mark directly above the form */}
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <UnrenderedMark className="h-[32px] w-auto shrink-0" />
          <span className="font-headline text-[24px] leading-7 font-medium tracking-[-0.025em] text-hero-ink">
            {BRAND_NAME.replace(/\.$/, "")}
            <span className="text-hero-active">.</span>
          </span>
        </div>

        {/* Restrained flat parchment form surface */}
        <section
          aria-labelledby="login-heading"
          className="w-full rounded-[16px] bg-hero-surface/70 border border-hero-ink/12 p-7 sm:p-8"
        >
          <div className="mb-6 flex flex-col gap-1">
            <h1
              id="login-heading"
              className="font-display text-[25px] leading-[31px] tracking-[-0.025em] font-medium text-hero-ink"
            >
              Sign in
            </h1>
            <p className="font-body text-[13.5px] leading-5 text-hero-ink/70">
              Enter your credentials to access the studio.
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
                className="font-label text-[12.5px] font-medium text-hero-ink/90"
              >
                Username
              </label>
              <input
                id="reviewer-username"
                name="username"
                type="text"
                autoComplete="username"
                placeholder="Enter username"
                required
                disabled={submitting}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="w-full min-h-[42px] rounded-[10px] bg-hero-bg border border-hero-ink/16 px-3.5 py-2 font-body text-[14px] text-hero-ink transition-colors duration-150 focus:outline-none focus:border-hero-ink/50 focus:ring-2 focus:ring-hero-active/20 disabled:opacity-60"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reviewer-password"
                className="font-label text-[12.5px] font-medium text-hero-ink/90"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="reviewer-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter password"
                  required
                  disabled={submitting}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full min-h-[42px] rounded-[10px] bg-hero-bg border border-hero-ink/16 pl-3.5 pr-10 py-2 font-body text-[14px] text-hero-ink transition-colors duration-150 focus:outline-none focus:border-hero-ink/50 focus:ring-2 focus:ring-hero-active/20 disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 rounded-[8px] text-hero-ink/60 transition-colors duration-150 hover:text-hero-ink hover:bg-hero-surface-secondary/70 focus-visible:outline-hero-active cursor-pointer"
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
                className="rounded-[10px] bg-hero-accent/10 border border-hero-accent/25 px-3.5 py-2.5 font-body text-[13px] leading-[18px] text-hero-accent"
              >
                {errorMessage}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 rounded-[10px] bg-hero-accent text-white font-label text-[14px] font-medium leading-5 transition-colors duration-150 hover:bg-hero-accent-hover focus-visible:outline-hero-active disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </section>

        <p className="mt-5 font-body text-[12px] leading-4 text-hero-ink/55 text-center">
          Sessions expire after 8 hours.
        </p>
      </div>
    </main>
  );
}
