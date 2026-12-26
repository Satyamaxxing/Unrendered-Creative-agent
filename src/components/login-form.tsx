"use client";

import { useState, type FormEvent } from "react";
import { BRAND_NAME, BRAND_STATEMENT, BRAND_TAGLINE } from "@/lib/client/constants";
import { UnrenderedMark } from "./icons";

export function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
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
    <div className="min-h-screen flex flex-col justify-between bg-surface text-on-surface px-4">
      <header className="w-full max-w-md mx-auto pt-8 flex items-center justify-center gap-2">
        <UnrenderedMark className="h-[24px] w-auto shrink-0" />
        <span className="font-headline text-[21px] leading-6 font-medium tracking-[-0.02em] text-on-surface">
          {BRAND_NAME.replace(/\.$/, "")}
          <span className="text-primary">.</span>
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center py-10">
        <section className="w-full max-w-md rounded-[24px] bg-surface-container-lowest border border-outline-variant p-7 sm:p-9 shadow-[0_8px_28px_-14px_rgba(27,28,26,0.14)] flex flex-col gap-6">
          <div className="flex flex-col gap-2 text-center">
            <p className="font-label text-[12px] font-medium text-secondary tracking-[0.02em]">
              {BRAND_TAGLINE}
            </p>
            <h1 className="font-headline text-[28px] leading-[34px] tracking-[-0.4px] font-medium text-on-surface">
              Reviewer sign in
            </h1>
            <p className="font-body text-[14px] leading-[21px] text-on-surface-variant text-pretty">
              Enter your assigned reviewer credentials to access the studio.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reviewer-username"
                className="font-label text-[12px] font-medium text-on-surface"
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
                className="w-full rounded-[12px] bg-surface-container-low border border-outline-variant px-3.5 py-2.5 font-body text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/40 disabled:opacity-60"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reviewer-password"
                className="font-label text-[12px] font-medium text-on-surface"
              >
                Password
              </label>
              <input
                id="reviewer-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                disabled={submitting}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-[12px] bg-surface-container-low border border-outline-variant px-3.5 py-2.5 font-body text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/40 disabled:opacity-60"
              />
            </div>

            {errorMessage ? (
              <p
                role="alert"
                className="rounded-[12px] bg-error-container/70 border border-error/20 px-3.5 py-2.5 font-body text-[13px] leading-[18px] text-on-error-container"
              >
                {errorMessage}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-primary text-on-primary font-label text-[14px] font-medium leading-5 transition-colors duration-120 hover:bg-primary-container disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="font-mono text-[11px] leading-4 text-on-surface-variant text-center">
            Private preview · Sessions expire after 8 hours
          </p>
        </section>
      </main>

      <footer className="w-full py-5 text-center">
        <span className="font-label text-[12px] leading-4 text-on-surface-variant">
          {BRAND_STATEMENT} · Powered by fal Agent SDK
        </span>
      </footer>
    </div>
  );
}
