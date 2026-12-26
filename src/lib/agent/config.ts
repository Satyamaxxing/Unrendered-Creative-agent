import { AppAgentError } from "./errors";

export const FAL_AGENT_SDK_VERSION = "1.11.0-alpha.4";
export const DEFAULT_AGENT_TIMEOUT_MS = 30_000;
export const MIN_AGENT_TIMEOUT_MS = 1_000;
export const MAX_AGENT_TIMEOUT_MS = 120_000;

export const ALLOWED_TEXT_TO_IMAGE_MODELS = [
  "fal-ai/flux/schnell",
  "fal-ai/flux/dev",
  "google/nano-banana-2.1",
  "openai/gpt-image-2",
] as const;

export type PermittedTextToImageModel =
  (typeof ALLOWED_TEXT_TO_IMAGE_MODELS)[number];

export const DEFAULT_PREFERRED_IMAGE_MODEL: PermittedTextToImageModel =
  "fal-ai/flux/schnell";

export type AgentMode = "mock" | "live";

export interface AgentRuntimeConfig {
  mode: AgentMode;
  timeoutMs: number;
  credentials?: string;
  credentialsConfigured: boolean;
  preferredImageModel: PermittedTextToImageModel;
  enforceReviewBeforeGenerating: boolean;
}

export function assertServerRuntime(moduleName: string): void {
  if (typeof window !== "undefined") {
    throw new Error(`${moduleName} is server-only and must not run in the browser.`);
  }
}

export function resolveAgentMode(
  env: Record<string, string | undefined> = process.env,
): AgentMode {
  const raw = env.FAL_AGENT_MODE?.trim().toLowerCase();
  if (!raw || raw === "mock") {
    return "mock";
  }
  if (raw === "live") {
    return "live";
  }
  throw new AppAgentError({
    code: "INVALID_CONFIG",
    httpStatus: 500,
    retryable: false,
    userMessage:
      'Invalid server configuration: FAL_AGENT_MODE must be "mock" or "live".',
    diagnostic: {
      sdkVersion: FAL_AGENT_SDK_VERSION,
      method: "resolveAgentMode",
    },
  });
}

export function resolveTimeoutMs(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env.FAL_AGENT_TIMEOUT_MS?.trim();
  if (!raw) {
    return DEFAULT_AGENT_TIMEOUT_MS;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
    throw new AppAgentError({
      code: "INVALID_CONFIG",
      httpStatus: 500,
      retryable: false,
      userMessage:
        "Invalid server configuration: FAL_AGENT_TIMEOUT_MS must be a positive integer.",
      diagnostic: {
        sdkVersion: FAL_AGENT_SDK_VERSION,
        method: "resolveTimeoutMs",
      },
    });
  }
  return Math.min(MAX_AGENT_TIMEOUT_MS, Math.max(MIN_AGENT_TIMEOUT_MS, parsed));
}

export function resolveLiveCredentials(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const singleKey = env.FAL_KEY?.trim();
  if (singleKey) {
    return singleKey;
  }
  const keyId = env.FAL_KEY_ID?.trim();
  const keySecret = env.FAL_KEY_SECRET?.trim();
  if (keyId && keySecret) {
    return `${keyId}:${keySecret}`;
  }
  return undefined;
}

export function resolvePreferredImageModel(
  env: Record<string, string | undefined> = process.env,
): PermittedTextToImageModel {
  const raw = env.FAL_AGENT_PREFERRED_IMAGE_MODEL?.trim();
  if (!raw) {
    return DEFAULT_PREFERRED_IMAGE_MODEL;
  }
  if (
    (ALLOWED_TEXT_TO_IMAGE_MODELS as readonly string[]).includes(raw)
  ) {
    return raw as PermittedTextToImageModel;
  }
  throw new AppAgentError({
    code: "INVALID_CONFIG",
    httpStatus: 500,
    retryable: false,
    userMessage:
      "Invalid server configuration: FAL_AGENT_PREFERRED_IMAGE_MODEL is not in the permitted text-to-image allowlist.",
    diagnostic: {
      sdkVersion: FAL_AGENT_SDK_VERSION,
      method: "resolvePreferredImageModel",
    },
  });
}

/**
 * Resolves server-side adapter configuration.
 * Defaults to mock mode (zero credentials required, zero network calls).
 * Live mode fails closed when credentials are missing and enforces reviewBeforeGenerating.
 */
export function resolveAgentConfig(
  env: Record<string, string | undefined> = process.env,
): AgentRuntimeConfig {
  assertServerRuntime("src/lib/agent/config.ts");

  const mode = resolveAgentMode(env);
  const timeoutMs = resolveTimeoutMs(env);
  const preferredImageModel = resolvePreferredImageModel(env);

  if (mode === "mock") {
    return {
      mode: "mock",
      timeoutMs,
      credentialsConfigured: false,
      preferredImageModel,
      enforceReviewBeforeGenerating: false,
    };
  }

  const credentials = resolveLiveCredentials(env);
  if (!credentials) {
    throw new AppAgentError({
      code: "MISSING_CREDENTIALS",
      httpStatus: 503,
      retryable: false,
      userMessage:
        "Live mode is enabled, but fal credentials are not configured on the server. Set FAL_KEY (or FAL_KEY_ID and FAL_KEY_SECRET) in .env.local, or switch FAL_AGENT_MODE=mock.",
      diagnostic: {
        sdkVersion: FAL_AGENT_SDK_VERSION,
        method: "resolveAgentConfig",
      },
    });
  }

  return {
    mode: "live",
    timeoutMs,
    credentials,
    credentialsConfigured: true,
    preferredImageModel,
    enforceReviewBeforeGenerating: true,
  };
}
