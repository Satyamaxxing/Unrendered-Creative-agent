import type { NextRequest } from "next/server";
import { assertServerRuntime } from "../agent/config";
import { AppAgentError } from "../agent/errors";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface SlidingWindowOptions {
  maxRequests: number;
  windowMs: number;
  maxKeys?: number;
  now?: () => number;
}

const DEFAULT_MAX_KEYS = 2_000;
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;

/**
 * Bounded single-process in-memory sliding-window limiter.
 * NOTE: All counters reset on server restart or Render free-tier spin-down.
 * This reduces accidental abuse/credit burn but is NOT a guaranteed spend cap.
 */
export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly now: () => number;
  private readonly buckets = new Map<string, number[]>();

  constructor(options: SlidingWindowOptions) {
    this.maxRequests = Math.max(1, Math.floor(options.maxRequests));
    this.windowMs = Math.max(1_000, Math.floor(options.windowMs));
    this.maxKeys = options.maxKeys ?? DEFAULT_MAX_KEYS;
    this.now = options.now ?? (() => Date.now());
  }

  private pruneKey(key: string, cutoff: number): number[] {
    const existing = this.buckets.get(key);
    if (!existing) return [];
    const active = existing.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      this.buckets.delete(key);
    } else if (active.length !== existing.length) {
      this.buckets.set(key, active);
    }
    return active;
  }

  private pruneAllIfNeeded(cutoff: number): void {
    if (this.buckets.size < this.maxKeys) return;
    for (const key of this.buckets.keys()) {
      this.pruneKey(key, cutoff);
    }
    while (this.buckets.size >= this.maxKeys) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey === undefined) break;
      this.buckets.delete(oldestKey);
    }
  }

  peek(key: string): RateLimitResult {
    const current = this.now();
    const cutoff = current - this.windowMs;
    const active = this.pruneKey(key, cutoff);
    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? current;
      const retryAfterMs = Math.max(1_000, oldest + this.windowMs - current);
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  consume(key: string): RateLimitResult {
    const current = this.now();
    const cutoff = current - this.windowMs;
    const active = this.pruneKey(key, cutoff);
    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? current;
      const retryAfterMs = Math.max(1_000, oldest + this.windowMs - current);
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
      };
    }
    this.pruneAllIfNeeded(cutoff);
    active.push(current);
    // Refresh insertion order for simple LRU eviction.
    this.buckets.delete(key);
    this.buckets.set(key, active);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  clear(): void {
    this.buckets.clear();
  }
}

export function getClientIpKey(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) {
      return first.slice(0, 64);
    }
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp.slice(0, 64);
  }
  return "unknown";
}

function resolveLimitEnv(
  raw: string | undefined,
  fallback: number,
  max: number,
): number {
  const trimmed = raw?.trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppAgentError({
      code: "INVALID_CONFIG",
      httpStatus: 500,
      retryable: false,
      userMessage: "Rate-limit configuration must be a positive integer.",
    });
  }
  return Math.min(max, parsed);
}

export function throwRateLimited(
  message: string,
  retryAfterSeconds: number,
): never {
  throw new AppAgentError({
    code: "RATE_LIMITED",
    httpStatus: 429,
    retryable: true,
    retryAfterSeconds,
    userMessage: message,
  });
}

interface GlobalRateLimiters {
  loginRequestsPerIp: SlidingWindowRateLimiter;
  loginFailuresPerIp: SlidingWindowRateLimiter;
  loginFailuresGlobal: SlidingWindowRateLimiter;
  genPerSession?: { limit: number; limiter: SlidingWindowRateLimiter };
  genGlobal?: { limit: number; limiter: SlidingWindowRateLimiter };
}

const globalForRateLimits = globalThis as unknown as {
  __unrenderedRateLimiters?: GlobalRateLimiters;
};

function getRateLimiters(): GlobalRateLimiters {
  assertServerRuntime("src/lib/security/rate-limit.ts");
  if (!globalForRateLimits.__unrenderedRateLimiters) {
    globalForRateLimits.__unrenderedRateLimiters = {
      loginRequestsPerIp: new SlidingWindowRateLimiter({
        maxRequests: 15,
        windowMs: FIFTEEN_MINUTES_MS,
      }),
      loginFailuresPerIp: new SlidingWindowRateLimiter({
        maxRequests: 5,
        windowMs: FIFTEEN_MINUTES_MS,
      }),
      loginFailuresGlobal: new SlidingWindowRateLimiter({
        maxRequests: 25,
        windowMs: FIFTEEN_MINUTES_MS,
        maxKeys: 1,
      }),
    };
  }
  return globalForRateLimits.__unrenderedRateLimiters;
}

export function checkLoginAttemptLimit(request: NextRequest): void {
  const limiters = getRateLimiters();
  const ipKey = getClientIpKey(request);

  const reqCheck = limiters.loginRequestsPerIp.consume(ipKey);
  if (!reqCheck.allowed) {
    throwRateLimited(
      `Too many sign-in attempts. Wait ${reqCheck.retryAfterSeconds}s before trying again.`,
      reqCheck.retryAfterSeconds,
    );
  }

  const failIpCheck = limiters.loginFailuresPerIp.peek(ipKey);
  if (!failIpCheck.allowed) {
    throwRateLimited(
      `Too many failed sign-in attempts. Wait ${failIpCheck.retryAfterSeconds}s before trying again.`,
      failIpCheck.retryAfterSeconds,
    );
  }

  const failGlobalCheck = limiters.loginFailuresGlobal.peek("global");
  if (!failGlobalCheck.allowed) {
    throwRateLimited(
      `Sign-in is temporarily throttled after repeated failed attempts. Wait ${failGlobalCheck.retryAfterSeconds}s.`,
      failGlobalCheck.retryAfterSeconds,
    );
  }
}

export function recordLoginFailure(request: NextRequest): void {
  const limiters = getRateLimiters();
  const ipKey = getClientIpKey(request);
  limiters.loginFailuresPerIp.consume(ipKey);
  limiters.loginFailuresGlobal.consume("global");
}

export function recordLoginSuccess(request: NextRequest): void {
  const limiters = getRateLimiters();
  limiters.loginFailuresPerIp.reset(getClientIpKey(request));
}

export function checkNewGenerationLimit(
  sessionId: string,
  env: Record<string, string | undefined> = process.env,
): void {
  const limiters = getRateLimiters();
  const perSessionLimit = resolveLimitEnv(
    env.RATE_LIMIT_GENERATIONS_PER_HOUR,
    12,
    1_000,
  );
  const globalLimit = resolveLimitEnv(
    env.RATE_LIMIT_GLOBAL_GENERATIONS_PER_HOUR,
    25,
    5_000,
  );

  if (!limiters.genPerSession || limiters.genPerSession.limit !== perSessionLimit) {
    limiters.genPerSession = {
      limit: perSessionLimit,
      limiter: new SlidingWindowRateLimiter({
        maxRequests: perSessionLimit,
        windowMs: ONE_HOUR_MS,
      }),
    };
  }
  if (!limiters.genGlobal || limiters.genGlobal.limit !== globalLimit) {
    limiters.genGlobal = {
      limit: globalLimit,
      limiter: new SlidingWindowRateLimiter({
        maxRequests: globalLimit,
        windowMs: ONE_HOUR_MS,
        maxKeys: 1,
      }),
    };
  }

  const sessionCheck = limiters.genPerSession.limiter.peek(sessionId);
  if (!sessionCheck.allowed) {
    throwRateLimited(
      `Generation request limit reached for this session (${perSessionLimit}/hour). Wait ${sessionCheck.retryAfterSeconds}s before starting a new request.`,
      sessionCheck.retryAfterSeconds,
    );
  }

  const globalCheck = limiters.genGlobal.limiter.peek("global");
  if (!globalCheck.allowed) {
    throwRateLimited(
      `Demo generation request limit reached (${globalLimit}/hour across this server). Wait ${globalCheck.retryAfterSeconds}s before trying again.`,
      globalCheck.retryAfterSeconds,
    );
  }

  limiters.genPerSession.limiter.consume(sessionId);
  limiters.genGlobal.limiter.consume("global");
}

export function resetRateLimitersForTests(): void {
  globalForRateLimits.__unrenderedRateLimiters = undefined;
}

export interface AsyncRateLimitBackend {
  check(params: {
    bucket: string;
    key: string;
    maxRequests: number;
    windowSeconds: number;
    consume: boolean;
  }): Promise<RateLimitResult>;
  reset(bucket: string, key: string): Promise<void>;
}

const FIFTEEN_MINUTES_SECONDS = 15 * 60;
const ONE_HOUR_SECONDS = 60 * 60;

export async function checkLoginAttemptLimitAsync(
  request: NextRequest,
  backend: AsyncRateLimitBackend,
): Promise<void> {
  const ipKey = getClientIpKey(request);

  const reqCheck = await backend.check({
    bucket: "login_req_ip",
    key: ipKey,
    maxRequests: 15,
    windowSeconds: FIFTEEN_MINUTES_SECONDS,
    consume: true,
  });
  if (!reqCheck.allowed) {
    throwRateLimited(
      `Too many sign-in attempts. Wait ${reqCheck.retryAfterSeconds}s before trying again.`,
      reqCheck.retryAfterSeconds,
    );
  }

  const failIpCheck = await backend.check({
    bucket: "login_fail_ip",
    key: ipKey,
    maxRequests: 5,
    windowSeconds: FIFTEEN_MINUTES_SECONDS,
    consume: false,
  });
  if (!failIpCheck.allowed) {
    throwRateLimited(
      `Too many failed sign-in attempts. Wait ${failIpCheck.retryAfterSeconds}s before trying again.`,
      failIpCheck.retryAfterSeconds,
    );
  }

  const failGlobalCheck = await backend.check({
    bucket: "login_fail_global",
    key: "global",
    maxRequests: 25,
    windowSeconds: FIFTEEN_MINUTES_SECONDS,
    consume: false,
  });
  if (!failGlobalCheck.allowed) {
    throwRateLimited(
      `Sign-in is temporarily throttled after repeated failed attempts. Wait ${failGlobalCheck.retryAfterSeconds}s.`,
      failGlobalCheck.retryAfterSeconds,
    );
  }
}

export async function recordLoginFailureAsync(
  request: NextRequest,
  backend: AsyncRateLimitBackend,
): Promise<void> {
  const ipKey = getClientIpKey(request);
  await backend.check({
    bucket: "login_fail_ip",
    key: ipKey,
    maxRequests: 5,
    windowSeconds: FIFTEEN_MINUTES_SECONDS,
    consume: true,
  });
  await backend.check({
    bucket: "login_fail_global",
    key: "global",
    maxRequests: 25,
    windowSeconds: FIFTEEN_MINUTES_SECONDS,
    consume: true,
  });
}

export async function recordLoginSuccessAsync(
  request: NextRequest,
  backend: AsyncRateLimitBackend,
): Promise<void> {
  await backend.reset("login_fail_ip", getClientIpKey(request));
}

export async function checkNewGenerationLimitAsync(
  sessionId: string,
  backend: AsyncRateLimitBackend,
  env: Record<string, string | undefined> = process.env,
): Promise<void> {
  const perSessionLimit = resolveLimitEnv(
    env.RATE_LIMIT_GENERATIONS_PER_HOUR,
    12,
    1_000,
  );
  const globalLimit = resolveLimitEnv(
    env.RATE_LIMIT_GLOBAL_GENERATIONS_PER_HOUR,
    25,
    5_000,
  );

  const sessionCheck = await backend.check({
    bucket: "gen_session",
    key: sessionId,
    maxRequests: perSessionLimit,
    windowSeconds: ONE_HOUR_SECONDS,
    consume: false,
  });
  if (!sessionCheck.allowed) {
    throwRateLimited(
      `Generation request limit reached for this session (${perSessionLimit}/hour). Wait ${sessionCheck.retryAfterSeconds}s before starting a new request.`,
      sessionCheck.retryAfterSeconds,
    );
  }

  const globalCheck = await backend.check({
    bucket: "gen_global",
    key: "global",
    maxRequests: globalLimit,
    windowSeconds: ONE_HOUR_SECONDS,
    consume: false,
  });
  if (!globalCheck.allowed) {
    throwRateLimited(
      `Demo generation request limit reached (${globalLimit}/hour across this server). Wait ${globalCheck.retryAfterSeconds}s before trying again.`,
      globalCheck.retryAfterSeconds,
    );
  }

  await backend.check({
    bucket: "gen_session",
    key: sessionId,
    maxRequests: perSessionLimit,
    windowSeconds: ONE_HOUR_SECONDS,
    consume: true,
  });
  await backend.check({
    bucket: "gen_global",
    key: "global",
    maxRequests: globalLimit,
    windowSeconds: ONE_HOUR_SECONDS,
    consume: true,
  });
}
