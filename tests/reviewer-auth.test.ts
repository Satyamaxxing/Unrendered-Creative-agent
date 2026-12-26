import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as healthGet } from "@/app/api/health/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { POST as sessionPost } from "@/app/api/session/route";
import { POST as createResponsePost } from "@/app/api/responses/route";
import { GET as getResponseGet } from "@/app/api/responses/[id]/route";
import { POST as answerResponsePost } from "@/app/api/responses/[id]/answer/route";
import { resetInFlightMapForTests } from "@/lib/agent/lifecycle";
import {
  createReviewerAuthToken,
  resolveReviewerAuthConfig,
  REVIEWER_AUTH_COOKIE_NAME,
  REVIEWER_AUTH_TTL_SECONDS,
  verifyReviewerAuthToken,
} from "@/lib/security/auth";
import { resetRateLimitersForTests } from "@/lib/security/rate-limit";
import { resetSharedStateStoreForTests } from "@/lib/storage/state-store";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/security/session";

const ORIGIN = "http://localhost:3000";
const HTTPS_ORIGIN = "https://unrendered-preview.onrender.com";
const TEST_SECRET = "phase5a-test-session-secret-0123456789abcdef";
const TEST_USER = "gostudio-reviewer";
const TEST_PASS = "Correct-Horse-Battery-Staple-99";

function extractCookieValue(setCookies: string[], name: string): string | null {
  for (const header of setCookies) {
    const firstPart = header.split(";")[0]?.trim() ?? "";
    const eq = firstPart.indexOf("=");
    if (eq > 0 && firstPart.slice(0, eq) === name) {
      return firstPart.slice(eq + 1);
    }
  }
  return null;
}

function makeRequest(params: {
  method: "GET" | "POST";
  url: string;
  body?: unknown;
  origin?: string;
  cookies?: Record<string, string>;
  headers?: Record<string, string>;
}): NextRequest {
  const headers = new Headers(params.headers);
  if (params.origin) {
    headers.set("origin", params.origin);
  }
  if (params.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  if (params.cookies) {
    const cookieStr = Object.entries(params.cookies)
      .filter(([, value]) => value !== undefined)
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
    if (cookieStr) {
      headers.set("cookie", cookieStr);
    }
  }
  return new NextRequest(params.url, {
    method: params.method,
    headers,
    ...(params.body !== undefined ? { body: JSON.stringify(params.body) } : {}),
  });
}

describe("reviewer authentication, fail-closed config, and rate limits", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOW_IN_MEMORY_STATE", "true");
    vi.stubEnv("FAL_AGENT_MODE", "mock");
    vi.stubEnv("SESSION_SECRET", TEST_SECRET);
    vi.stubEnv("REVIEWER_USERNAME", TEST_USER);
    vi.stubEnv("REVIEWER_PASSWORD", TEST_PASS);
    vi.stubEnv("RATE_LIMIT_GENERATIONS_PER_HOUR", "2");
    vi.stubEnv("RATE_LIMIT_GLOBAL_GENERATIONS_PER_HOUR", "4");
    resetRateLimitersForTests();
    resetSharedStateStoreForTests();
    resetInFlightMapForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetRateLimitersForTests();
    resetSharedStateStoreForTests();
  });

  it("requires reviewer auth in production and fails closed when secrets are missing or weak", () => {
    expect(() =>
      resolveReviewerAuthConfig({
        NODE_ENV: "production",
        REVIEWER_AUTH_ENABLED: "false",
        SESSION_SECRET: TEST_SECRET,
        REVIEWER_USERNAME: TEST_USER,
        REVIEWER_PASSWORD: TEST_PASS,
      }),
    ).toThrow(/cannot be disabled/i);

    expect(() =>
      resolveReviewerAuthConfig({
        NODE_ENV: "production",
        SESSION_SECRET: TEST_SECRET,
        REVIEWER_PASSWORD: TEST_PASS,
      }),
    ).toThrow(/REVIEWER_USERNAME/i);

    expect(() =>
      resolveReviewerAuthConfig({
        NODE_ENV: "production",
        SESSION_SECRET: TEST_SECRET,
        REVIEWER_USERNAME: TEST_USER,
        REVIEWER_PASSWORD: "short",
      }),
    ).toThrow(/12 characters/i);

    expect(() =>
      resolveReviewerAuthConfig({
        NODE_ENV: "production",
        SESSION_SECRET: "too-short",
        REVIEWER_USERNAME: TEST_USER,
        REVIEWER_PASSWORD: TEST_PASS,
      }),
    ).toThrow(/32 characters/i);

    expect(
      resolveReviewerAuthConfig({ NODE_ENV: "test" }),
    ).toEqual({ enabled: false });
  });

  it("exposes minimal unauthenticated liveness health endpoint without leaking config", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("blocks direct unauthenticated calls to all studio API routes even with a valid ownership cookie", async () => {
    const forgedSidCookie = createSessionToken("sess_abc123", TEST_SECRET);
    const cookies = { [SESSION_COOKIE_NAME]: forgedSidCookie };

    const r1 = await sessionPost(
      makeRequest({ method: "POST", url: `${ORIGIN}/api/session`, origin: ORIGIN, cookies }),
    );
    expect(r1.status).toBe(401);
    expect((await r1.json()).error.code).toBe("AUTH_REQUIRED");

    const r2 = await createResponsePost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/responses`,
        origin: ORIGIN,
        cookies,
        body: { prompt: "Test mug", idempotencyKey: "k_unauth_1" },
      }),
    );
    expect(r2.status).toBe(401);

    const r3 = await getResponseGet(
      makeRequest({
        method: "GET",
        url: `${ORIGIN}/api/responses/resp_123`,
        cookies,
      }),
      { params: Promise.resolve({ id: "resp_123" }) },
    );
    expect(r3.status).toBe(401);

    const r4 = await answerResponsePost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/responses/resp_123/answer`,
        origin: ORIGIN,
        cookies,
        body: {
          inputRequestId: "inp_1",
          idempotencyKey: "k_ans_1",
          answer: { kind: "approval", decision: "approve" },
        },
      }),
      { params: Promise.resolve({ id: "resp_123" }) },
    );
    expect(r4.status).toBe(401);

    // Session ownership token must never verify as a reviewer auth token.
    const authConfig = resolveReviewerAuthConfig();
    expect(authConfig.enabled).toBe(true);
    if (authConfig.enabled) {
      expect(verifyReviewerAuthToken(forgedSidCookie, authConfig)).toBeNull();
    }
  });

  it("authenticates with HttpOnly cookies, sets Secure on HTTPS only, rejects expired/rotated tokens, and logs out cleanly", async () => {
    // Reject cross-origin login
    const crossOrigin = await loginPost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/auth/login`,
        origin: "https://evil.example",
        body: { username: TEST_USER, password: TEST_PASS },
      }),
    );
    expect(crossOrigin.status).toBe(403);

    // Invalid password -> 401 generic message
    const badLogin = await loginPost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/auth/login`,
        origin: ORIGIN,
        body: { username: TEST_USER, password: "wrong-password-123" },
      }),
    );
    expect(badLogin.status).toBe(401);
    expect((await badLogin.json()).error.message).toBe("Invalid username or password.");

    // Valid HTTPS login -> Secure + HttpOnly + SameSite=Lax + 8h Max-Age
    const goodHttps = await loginPost(
      makeRequest({
        method: "POST",
        url: `${HTTPS_ORIGIN}/api/auth/login`,
        origin: HTTPS_ORIGIN,
        headers: { "x-forwarded-proto": "https" },
        body: { username: TEST_USER, password: TEST_PASS },
      }),
    );
    expect(goodHttps.status).toBe(200);
    const setCookies = goodHttps.headers.getSetCookie();
    const authCookieHeader = setCookies.find((c) =>
      c.startsWith(`${REVIEWER_AUTH_COOKIE_NAME}=`),
    );
    expect(authCookieHeader).toContain("HttpOnly");
    expect(authCookieHeader).toContain("SameSite=lax");
    expect(authCookieHeader).toContain("Secure");
    expect(authCookieHeader).toContain(`Max-Age=${REVIEWER_AUTH_TTL_SECONDS}`);

    const authToken = extractCookieValue(setCookies, REVIEWER_AUTH_COOKIE_NAME)!;
    expect(authToken).toBeTruthy();

    // Token expiry & password rotation invalidate immediately
    const cfg = resolveReviewerAuthConfig();
    expect(cfg.enabled).toBe(true);
    if (cfg.enabled) {
      const expired = createReviewerAuthToken(cfg, Date.now() - REVIEWER_AUTH_TTL_SECONDS * 1_000 - 1_000);
      expect(verifyReviewerAuthToken(expired, cfg)).toBeNull();
      const rotated = resolveReviewerAuthConfig({
        NODE_ENV: "production",
        SESSION_SECRET: TEST_SECRET,
        REVIEWER_USERNAME: TEST_USER,
        REVIEWER_PASSWORD: "Brand-New-Rotated-Password-42",
      });
      expect(rotated.enabled).toBe(true);
      if (rotated.enabled) {
        expect(verifyReviewerAuthToken(authToken, rotated)).toBeNull();
      }
    }

    // Authenticated POST /api/session works on HTTP localhost without Secure flag leak
    const goodHttp = await loginPost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/auth/login`,
        origin: ORIGIN,
        body: { username: TEST_USER, password: TEST_PASS },
      }),
    );
    const httpCookieHeader = goodHttp.headers
      .getSetCookie()
      .find((c) => c.startsWith(`${REVIEWER_AUTH_COOKIE_NAME}=`))!;
    expect(httpCookieHeader).not.toContain("Secure");
    const httpAuthToken = extractCookieValue(
      goodHttp.headers.getSetCookie(),
      REVIEWER_AUTH_COOKIE_NAME,
    )!;

    const sessRes = await sessionPost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/session`,
        origin: ORIGIN,
        cookies: { [REVIEWER_AUTH_COOKIE_NAME]: httpAuthToken },
      }),
    );
    expect(sessRes.status).toBe(201);

    // Logout clears both reviewer auth and session cookies
    const logoutRes = await logoutPost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/auth/logout`,
        origin: ORIGIN,
      }),
    );
    expect(logoutRes.status).toBe(200);
    const cleared = logoutRes.headers.getSetCookie();
    expect(
      cleared.some((c) => c.startsWith(`${REVIEWER_AUTH_COOKIE_NAME}=;`) || c.includes(`${REVIEWER_AUTH_COOKIE_NAME}=`) && c.includes("Max-Age=0")),
    ).toBe(true);
    expect(
      cleared.some((c) => c.includes(`${SESSION_COOKIE_NAME}=`) && c.includes("Max-Age=0")),
    ).toBe(true);
  });

  it("rate limits failed login attempts with 429 and Retry-After", async () => {
    for (let i = 0; i < 5; i += 1) {
      const res = await loginPost(
        makeRequest({
          method: "POST",
          url: `${ORIGIN}/api/auth/login`,
          origin: ORIGIN,
          headers: { "x-forwarded-for": "203.0.113.10" },
          body: { username: TEST_USER, password: "wrong-password-123" },
        }),
      );
      expect(res.status).toBe(401);
    }

    const blocked = await loginPost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/auth/login`,
        origin: ORIGIN,
        headers: { "x-forwarded-for": "203.0.113.10" },
        body: { username: TEST_USER, password: TEST_PASS },
      }),
    );
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("rate limits new generations per session while still allowing idempotent replay", async () => {
    const loginRes = await loginPost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/auth/login`,
        origin: ORIGIN,
        body: { username: TEST_USER, password: TEST_PASS },
      }),
    );
    const authToken = extractCookieValue(
      loginRes.headers.getSetCookie(),
      REVIEWER_AUTH_COOKIE_NAME,
    )!;

    const sessRes = await sessionPost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/session`,
        origin: ORIGIN,
        cookies: { [REVIEWER_AUTH_COOKIE_NAME]: authToken },
      }),
    );
    const sidToken = extractCookieValue(
      sessRes.headers.getSetCookie(),
      SESSION_COOKIE_NAME,
    )!;
    const storeInstanceId = (await sessRes.json()).session.storeInstanceId as string;

    const cookies = {
      [REVIEWER_AUTH_COOKIE_NAME]: authToken,
      [SESSION_COOKIE_NAME]: sidToken,
    };

    const first = await createResponsePost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/responses`,
        origin: ORIGIN,
        cookies,
        headers: { "x-store-instance-id": storeInstanceId },
        body: { prompt: "First mug", idempotencyKey: "rl_key_1" },
      }),
    );
    expect(first.status).toBe(201);

    const second = await createResponsePost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/responses`,
        origin: ORIGIN,
        cookies,
        headers: { "x-store-instance-id": storeInstanceId },
        body: { prompt: "Second mug", idempotencyKey: "rl_key_2" },
      }),
    );
    expect(second.status).toBe(201);

    // 3rd genuinely new request hits per-session limit (2/hr in this test)
    const third = await createResponsePost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/responses`,
        origin: ORIGIN,
        cookies,
        headers: { "x-store-instance-id": storeInstanceId },
        body: { prompt: "Third mug", idempotencyKey: "rl_key_3" },
      }),
    );
    expect(third.status).toBe(429);
    expect(Number(third.headers.get("retry-after"))).toBeGreaterThan(0);

    // Exact-key replay of the 1st request still succeeds safely!
    const replay = await createResponsePost(
      makeRequest({
        method: "POST",
        url: `${ORIGIN}/api/responses`,
        origin: ORIGIN,
        cookies,
        headers: { "x-store-instance-id": storeInstanceId },
        body: { prompt: "First mug", idempotencyKey: "rl_key_1" },
      }),
    );
    expect(replay.status).toBe(200);
    expect((await replay.json()).replayed).toBe(true);
  });
});
