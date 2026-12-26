import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { assertServerRuntime } from "../agent/config";
import { AppAgentError } from "../agent/errors";
import { resolveSessionSecret, SESSION_COOKIE_NAME } from "./session";

export const REVIEWER_AUTH_COOKIE_NAME = "unrendered_auth";
export const REVIEWER_AUTH_TTL_SECONDS = 8 * 60 * 60;
const REVIEWER_AUTH_TTL_MS = REVIEWER_AUTH_TTL_SECONDS * 1_000;
const MIN_PRODUCTION_PASSWORD_LENGTH = 12;
const AUTH_TOKEN_DOMAIN = "unrendered-auth-v1:";
const PASSWORD_DIGEST_DOMAIN = "unrendered-auth-pwd-v1:";

export type ReviewerAuthConfig =
  | { enabled: false }
  | {
      enabled: true;
      username: string;
      password: string;
      secret: string;
      passwordDigest: string;
    };

export interface VerifiedReviewerSession {
  username: string;
  issuedAt: number;
  expiresAt: number;
}

interface AuthTokenPayload {
  sub: string;
  pwd: string;
  iat: number;
  exp: number;
  jti: string;
}

function sha256Bytes(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function constantTimeEquals(a: string, b: string): boolean {
  const hashA = sha256Bytes(a);
  const hashB = sha256Bytes(b);
  return timingSafeEqual(hashA, hashB);
}

function computePasswordDigest(password: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`${PASSWORD_DIGEST_DOMAIN}${password}`)
    .digest("base64url")
    .slice(0, 16);
}

function signAuthPayload(payloadB64: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`${AUTH_TOKEN_DOMAIN}${payloadB64}`)
    .digest("base64url");
}

function authConfigError(message: string): AppAgentError {
  return new AppAgentError({
    code: "INVALID_CONFIG",
    httpStatus: 500,
    retryable: false,
    userMessage: message,
  });
}

/**
 * Resolves reviewer authentication configuration.
 * - Production (NODE_ENV=production): ALWAYS enabled and fails closed when secrets are missing/weak.
 * - Local dev / tests: disabled unless REVIEWER_AUTH_ENABLED=true.
 */
export function resolveReviewerAuthConfig(
  env: Record<string, string | undefined> = process.env,
): ReviewerAuthConfig {
  assertServerRuntime("src/lib/security/auth.ts");

  const isProd = env.NODE_ENV === "production";
  const rawToggle = env.REVIEWER_AUTH_ENABLED?.trim().toLowerCase();

  if (rawToggle && rawToggle !== "true" && rawToggle !== "false") {
    throw authConfigError(
      'Invalid server configuration: REVIEWER_AUTH_ENABLED must be "true" or "false".',
    );
  }

  if (isProd && rawToggle === "false") {
    throw authConfigError(
      "Reviewer authentication cannot be disabled when NODE_ENV=production.",
    );
  }

  const enabled = isProd || rawToggle === "true";
  if (!enabled) {
    return { enabled: false };
  }

  const secret = resolveSessionSecret(env);
  const username = env.REVIEWER_USERNAME?.trim() ?? "";
  const password = env.REVIEWER_PASSWORD ?? "";

  if (!username) {
    throw authConfigError(
      "Server authentication is misconfigured: REVIEWER_USERNAME is required.",
    );
  }
  if (!password) {
    throw authConfigError(
      "Server authentication is misconfigured: REVIEWER_PASSWORD is required.",
    );
  }
  if (isProd && password.length < MIN_PRODUCTION_PASSWORD_LENGTH) {
    throw authConfigError(
      `Server authentication is misconfigured: REVIEWER_PASSWORD must be at least ${MIN_PRODUCTION_PASSWORD_LENGTH} characters in production.`,
    );
  }

  return {
    enabled: true,
    username,
    password,
    secret,
    passwordDigest: computePasswordDigest(password, secret),
  };
}

export function verifyReviewerCredentials(
  username: string,
  password: string,
  config: Extract<ReviewerAuthConfig, { enabled: true }>,
): boolean {
  const userMatches = constantTimeEquals(username.trim(), config.username);
  const passMatches = constantTimeEquals(password, config.password);
  return userMatches && passMatches;
}

export function createReviewerAuthToken(
  config: Extract<ReviewerAuthConfig, { enabled: true }>,
  now = Date.now(),
): string {
  const payload: AuthTokenPayload = {
    sub: config.username,
    pwd: config.passwordDigest,
    iat: now,
    exp: now + REVIEWER_AUTH_TTL_MS,
    jti: randomBytes(12).toString("base64url"),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = signAuthPayload(payloadB64, config.secret);
  return `${payloadB64}.${sig}`;
}

export function verifyReviewerAuthToken(
  token: string | undefined,
  config: Extract<ReviewerAuthConfig, { enabled: true }>,
  now = Date.now(),
): VerifiedReviewerSession | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = signAuthPayload(payloadB64, config.secret);
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object") return null;
  const payload = parsed as Partial<AuthTokenPayload>;
  if (
    typeof payload.sub !== "string" ||
    typeof payload.pwd !== "string" ||
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number" ||
    typeof payload.jti !== "string"
  ) {
    return null;
  }

  if (!Number.isFinite(payload.exp) || payload.exp <= now) {
    return null;
  }
  if (!Number.isFinite(payload.iat) || payload.iat > now + 60_000) {
    return null;
  }

  const subMatches = constantTimeEquals(payload.sub, config.username);
  const pwdMatches = constantTimeEquals(payload.pwd, config.passwordDigest);
  if (!subMatches || !pwdMatches) {
    return null;
  }

  return {
    username: payload.sub,
    issuedAt: payload.iat,
    expiresAt: payload.exp,
  };
}

export function requireReviewerAuth(
  request: NextRequest,
  env: Record<string, string | undefined> = process.env,
): { enabled: boolean; username: string | null } {
  const config = resolveReviewerAuthConfig(env);
  if (!config.enabled) {
    return { enabled: false, username: null };
  }
  const token = request.cookies.get(REVIEWER_AUTH_COOKIE_NAME)?.value;
  const verified = verifyReviewerAuthToken(token, config);
  if (!verified) {
    throw new AppAgentError({
      code: "AUTH_REQUIRED",
      httpStatus: 401,
      retryable: false,
      userMessage: "Sign in required. Please authenticate to access unrendered.",
    });
  }
  return { enabled: true, username: verified.username };
}

export function setReviewerAuthCookie(
  response: NextResponse,
  token: string,
  secure: boolean,
): void {
  response.cookies.set(REVIEWER_AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: REVIEWER_AUTH_TTL_SECONDS,
  });
}

export function clearReviewerAndSessionCookies(
  response: NextResponse,
  secure: boolean,
): void {
  response.cookies.set(REVIEWER_AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: 0,
  });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: 0,
  });
}
