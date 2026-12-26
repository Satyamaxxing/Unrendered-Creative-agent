import type { NextRequest } from "next/server";
import { AppAgentError } from "@/lib/agent/errors";
import {
  assertSameOrigin,
  errorToResponse,
  isHttpsRequest,
  jsonNoStore,
  readBoundedJsonBody,
} from "@/lib/http/request";
import {
  createReviewerAuthToken,
  resolveReviewerAuthConfig,
  setReviewerAuthCookie,
  verifyReviewerCredentials,
} from "@/lib/security/auth";
import {
  checkLoginAttemptLimitAsync,
  recordLoginFailureAsync,
  recordLoginSuccessAsync,
} from "@/lib/security/rate-limit";
import { resolveSharedStateStore } from "@/lib/storage/state-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_LOGIN_BODY_BYTES = 4_096;

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const config = resolveReviewerAuthConfig();
    if (!config.enabled) {
      throw new AppAgentError({
        code: "CONFLICT",
        httpStatus: 409,
        retryable: false,
        userMessage: "Reviewer authentication is not enabled in this environment.",
      });
    }

    const stateStore = resolveSharedStateStore();
    await checkLoginAttemptLimitAsync(request, stateStore.rateLimits);

    const body = await readBoundedJsonBody(request, MAX_LOGIN_BODY_BYTES);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new AppAgentError({
        code: "VALIDATION_ERROR",
        httpStatus: 400,
        retryable: false,
        userMessage: "Username and password are required.",
      });
    }

    const record = body as Record<string, unknown>;
    const username = typeof record.username === "string" ? record.username : "";
    const password = typeof record.password === "string" ? record.password : "";

    if (!username.trim() || !password) {
      throw new AppAgentError({
        code: "VALIDATION_ERROR",
        httpStatus: 400,
        retryable: false,
        userMessage: "Username and password are required.",
      });
    }

    if (username.length > 200 || password.length > 500) {
      await recordLoginFailureAsync(request, stateStore.rateLimits);
      throw new AppAgentError({
        code: "UNAUTHORIZED",
        httpStatus: 401,
        retryable: false,
        userMessage: "Invalid username or password.",
      });
    }

    const valid = verifyReviewerCredentials(username, password, config);
    if (!valid) {
      await recordLoginFailureAsync(request, stateStore.rateLimits);
      throw new AppAgentError({
        code: "UNAUTHORIZED",
        httpStatus: 401,
        retryable: false,
        userMessage: "Invalid username or password.",
      });
    }

    await recordLoginSuccessAsync(request, stateStore.rateLimits);
    const token = createReviewerAuthToken(config);
    const response = jsonNoStore(
      { authenticated: true, username: config.username },
      200,
    );
    setReviewerAuthCookie(response, token, isHttpsRequest(request));
    return response;
  } catch (error) {
    return errorToResponse(error, "POST /api/auth/login");
  }
}
