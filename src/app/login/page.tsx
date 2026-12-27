import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import {
  resolveReviewerAuthConfig,
  REVIEWER_AUTH_COOKIE_NAME,
  verifyReviewerAuthToken,
  type ReviewerAuthConfig,
} from "@/lib/security/auth";

export const dynamic = "force-dynamic";

function ConfigurationNotice() {
  return (
    <main className="min-h-svh flex items-center justify-center bg-hero-bg text-hero-ink px-4">
      <section className="max-w-md rounded-[24px] bg-hero-surface border border-hero-border p-8 text-center flex flex-col gap-2.5 shadow-[0_20px_54px_-28px_rgba(53,61,106,0.28)]">
        <h1 className="font-display text-[24px] leading-8 font-medium tracking-[-0.02em] text-hero-ink">
          Studio configuration incomplete
        </h1>
        <p className="font-body text-[14px] leading-[22px] text-hero-ink/80">
          Required server authentication secrets are not configured. Contact the
          deployment owner to complete setup.
        </p>
      </section>
    </main>
  );
}

export default async function LoginPage() {
  let config: ReviewerAuthConfig;
  try {
    config = resolveReviewerAuthConfig();
  } catch {
    return <ConfigurationNotice />;
  }

  if (!config.enabled) {
    redirect("/");
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(REVIEWER_AUTH_COOKIE_NAME)?.value;
  if (verifyReviewerAuthToken(token, config)) {
    redirect("/");
  }

  return <LoginForm />;
}
