import { NextResponse, type NextRequest } from "next/server";
import { assertServerRuntime } from "../agent/config";
import { AppAgentError, normalizeAgentError } from "../agent/errors";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  generateSessionId,
  resolveSessionSecret,
  verifySessionToken,
} from "../security/session";

export const MAX_JSON_BODY_BYTES = 32_768;
export const STORE_INSTANCE_HEADER = "x-store-instance-id";
const SESSION_COOKIE_MAX_AGE_SECONDS = 24 * 60 * 60;

export function isHttpsRequest(request: NextRequest): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim().toLowerCase();
    if (first === "https") return true;
    if (first === "http") return false;
  }
  return request.nextUrl.protocol === "https:";
}

function getExpectedOrigin(request: NextRequest): string {
  const proto = isHttpsRequest(request) ? "https" : "http";
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim() ||
    request.nextUrl.host;
  return `${proto}://${host}`.toLowerCase();
}

/**
 * Rejects unauthorized cross-origin mutation requests (CSRF protection for local/hosted API).
 * Blocks explicit cross-site Fetch Metadata and any Origin header that does not match the request origin.
 */
export function assertSameOrigin(request: NextRequest): void {
  const fetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite === "cross-site") {
    throw new AppAgentError({
      code: "UNAUTHORIZED",
      httpStatus: 403,
      retryable: false,
      userMessage: "Cross-origin mutation requests are not allowed.",
    });
  }

  const originHeader = request.headers.get("origin")?.trim();
  if (!originHeader) {
    return;
  }

  let parsedOrigin: string;
  try {
    parsedOrigin = new URL(originHeader).origin.toLowerCase();
  } catch {
    throw new AppAgentError({
      code: "UNAUTHORIZED",
      httpStatus: 403,
      retryable: false,
      userMessage: "Invalid Origin header.",
    });
  }

  if (parsedOrigin !== getExpectedOrigin(request)) {
    throw new AppAgentError({
      code: "UNAUTHORIZED",
      httpStatus: 403,
      retryable: false,
      userMessage: "Cross-origin mutation requests are not allowed.",
    });
  }
}

export async function readBoundedJsonBody(
  request: NextRequest,
  maxBytes = MAX_JSON_BODY_BYTES,
): Promise<unknown> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType && !contentType.includes("application/json")) {
    throw new AppAgentError({
      code: "VALIDATION_ERROR",
      httpStatus: 415,
      retryable: false,
      userMessage: "Content-Type must be application/json.",
    });
  }

  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      throw new AppAgentError({
        code: "VALIDATION_ERROR",
        httpStatus: 413,
        retryable: false,
        userMessage: `Request body exceeds maximum size of ${maxBytes} bytes.`,
      });
    }
  }

  const reader = request.body?.getReader();
  if (!reader) {
    throw new AppAgentError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      retryable: false,
      userMessage: "Request body is required.",
    });
  }

  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new AppAgentError({
          code: "VALIDATION_ERROR",
          httpStatus: 413,
          retryable: false,
          userMessage: `Request body exceeds maximum size of ${maxBytes} bytes.`,
        });
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof AppAgentError) throw error;
    throw new AppAgentError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      retryable: false,
      userMessage: "Could not read request body.",
      cause: error,
    });
  }

  if (total === 0) {
    throw new AppAgentError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      retryable: false,
      userMessage: "Request body must be valid JSON.",
    });
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(combined);
    return JSON.parse(text) as unknown;
  } catch {
    throw new AppAgentError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      retryable: false,
      userMessage: "Malformed JSON or invalid UTF-8 in request body.",
    });
  }
}

export function getExpectedStoreInstanceId(request: NextRequest): string | undefined {
  const raw = request.headers.get(STORE_INSTANCE_HEADER)?.trim();
  return raw || undefined;
}

export function requireSessionId(
  request: NextRequest,
  env: Record<string, string | undefined> = process.env,
): string {
  assertServerRuntime("src/lib/http/request.ts");
  const secret = resolveSessionSecret(env);
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const sessionId = verifySessionToken(token, secret);
  if (!sessionId) {
    throw new AppAgentError({
      code: "UNAUTHORIZED",
      httpStatus: 401,
      retryable: false,
      userMessage: "Session is missing or invalid. Call POST /api/session first.",
    });
  }
  return sessionId;
}

export function resolveOrCreateSession(
  request: NextRequest,
  env: Record<string, string | undefined> = process.env,
): {
  sessionId: string;
  recovered: boolean;
  setCookie: (response: NextResponse) => void;
} {
  assertServerRuntime("src/lib/http/request.ts");
  const secret = resolveSessionSecret(env);
  const existingToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const verifiedId = verifySessionToken(existingToken, secret);
  const sessionId = verifiedId ?? generateSessionId();
  const signedToken = createSessionToken(sessionId, secret);
  const secure = isHttpsRequest(request);

  return {
    sessionId,
    recovered: Boolean(verifiedId),
    setCookie(response: NextResponse) {
      response.cookies.set(SESSION_COOKIE_NAME, signedToken, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure,
        maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
      });
    },
  };
}

export function jsonNoStore(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export function errorToResponse(error: unknown, method: string): NextResponse {
  const appError =
    error instanceof AppAgentError
      ? error
      : normalizeAgentError(error, { method });
  const headers: Record<string, string> = {
    "Cache-Control": "no-store",
  };
  if (appError.retryAfterSeconds !== undefined && appError.retryAfterSeconds > 0) {
    headers["Retry-After"] = String(Math.ceil(appError.retryAfterSeconds));
  }
  return NextResponse.json(appError.toPublicJson(), {
    status: appError.httpStatus,
    headers,
  });
}
