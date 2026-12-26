import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { StudioApp } from "@/components/studio-app";
import {
  resolveReviewerAuthConfig,
  REVIEWER_AUTH_COOKIE_NAME,
  verifyReviewerAuthToken,
  type ReviewerAuthConfig,
} from "@/lib/security/auth";

export const dynamic = "force-dynamic";

function ConfigurationNotice() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-surface text-on-surface px-4">
      <section className="max-w-md rounded-[20px] bg-surface-container-lowest border border-outline-variant p-7 text-center flex flex-col gap-2">
        <h1 className="font-headline text-[22px] font-medium text-on-surface">
          Studio configuration incomplete
        </h1>
        <p className="font-body text-[14px] leading-[21px] text-on-surface-variant">
          Required server authentication secrets are not configured. Contact the
          deployment owner to complete setup.
        </p>
      </section>
    </main>
  );
}

export default async function HomePage() {
  let config: ReviewerAuthConfig;
  try {
    config = resolveReviewerAuthConfig();
  } catch {
    return <ConfigurationNotice />;
  }

  if (config.enabled) {
    const cookieStore = await cookies();
    const token = cookieStore.get(REVIEWER_AUTH_COOKIE_NAME)?.value;
    if (!verifyReviewerAuthToken(token, config)) {
      redirect("/login");
    }
  }

  return <StudioApp authEnabled={config.enabled} />;
}
