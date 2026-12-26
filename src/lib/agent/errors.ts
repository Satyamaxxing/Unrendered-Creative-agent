import {
  AgentProtocolError,
  AgentRequestError,
  type AgentFailure,
} from "@fal-ai/client";

export const SDK_VERSION = "1.11.0-alpha.4";

export type AppAgentErrorCode =
  | "INVALID_CONFIG"
  | "MISSING_CREDENTIALS"
  | "MISSING_SESSION_SECRET"
  | "VALIDATION_ERROR"
  | "AUTH_REQUIRED"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "IDEMPOTENCY_CONFLICT"
  | "RECOVERY_UNAVAILABLE"
  | "APPROVAL_MODEL_UNVERIFIED"
  | "MODEL_NOT_PERMITTED"
  | "INSUFFICIENT_CREDITS"
  | "CONFLICT"
  | "GONE"
  | "RATE_LIMITED"
  | "AUTH_ERROR"
  | "STORAGE_UNAVAILABLE"
  | "PROVIDER_UNAVAILABLE"
  | "TIMEOUT"
  | "PROTOCOL_ERROR"
  | "EXECUTION_FAILED"
  | "UNKNOWN_ERROR";

export interface AppAgentErrorDiagnostic {
  sdkVersion: string;
  method?: string;
  upstreamStatus?: number;
  responseId?: string;
  idempotencyKey?: string;
  phase?: string;
  failureCode?: string;
}

export interface AppAgentErrorInit {
  code: AppAgentErrorCode;
  httpStatus: number;
  retryable: boolean;
  userMessage: string;
  retryAfterSeconds?: number;
  diagnostic?: Partial<AppAgentErrorDiagnostic>;
  cause?: unknown;
}

/**
 * Safe error envelope shared across the SDK adapter, security helpers, and future API routes.
 * Never embeds credentials, raw headers, stack traces, or full user prompts in userMessage/diagnostic.
 */
export class AppAgentError extends Error {
  readonly code: AppAgentErrorCode;
  readonly httpStatus: number;
  readonly retryable: boolean;
  readonly retryAfterSeconds?: number;
  readonly userMessage: string;
  readonly diagnostic: AppAgentErrorDiagnostic;

  constructor(init: AppAgentErrorInit) {
    super(init.userMessage, init.cause !== undefined ? { cause: init.cause } : undefined);
    this.name = "AppAgentError";
    this.code = init.code;
    this.httpStatus = init.httpStatus;
    this.retryable = init.retryable;
    this.retryAfterSeconds = init.retryAfterSeconds;
    this.userMessage = redactSecrets(init.userMessage);
    this.diagnostic = {
      sdkVersion: SDK_VERSION,
      ...init.diagnostic,
    };
  }

  toPublicJson(): {
    error: {
      code: AppAgentErrorCode;
      message: string;
      retryable: boolean;
      responseId?: string;
    };
  } {
    return {
      error: {
        code: this.code,
        message: this.userMessage,
        retryable: this.retryable,
        ...(this.diagnostic.responseId
          ? { responseId: this.diagnostic.responseId }
          : {}),
      },
    };
  }
}

export function redactSecrets(input: string): string {
  return input
    .replace(/\bKey\s+[^\s"']+/gi, "Key [REDACTED]")
    .replace(/\b(FAL_KEY(?:_SECRET|_ID)?\s*[=:]\s*)[^\s"']+/gi, "$1[REDACTED]")
    .replace(/\bBearer\s+[^\s"']+/gi, "Bearer [REDACTED]");
}

function isInsufficientCreditsMessage(message: string): boolean {
  return /insufficient\s+(credit|credits|balance|funds)|out\s+of\s+credits|exhausted\s+balance|credit\s+limit/i.test(
    message,
  );
}

function isTimeoutOrAbort(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const name = "name" in error ? String(error.name) : "";
  const message = "message" in error ? String(error.message) : "";
  return (
    name === "TimeoutError" ||
    name === "AbortError" ||
    /timed?\s*out|timeout/i.test(message)
  );
}

export interface NormalizeErrorContext {
  method: string;
  responseId?: string;
  idempotencyKey?: string;
  phase?: string;
  /** True when the caller is performing a read-only operation (safe to retry blindly). */
  isReadOnly?: boolean;
}

export function normalizeAgentError(
  error: unknown,
  context: NormalizeErrorContext,
): AppAgentError {
  if (error instanceof AppAgentError) {
    return error;
  }

  const baseDiagnostic: Partial<AppAgentErrorDiagnostic> = {
    method: context.method,
    ...(context.responseId ? { responseId: context.responseId } : {}),
    ...(context.idempotencyKey ? { idempotencyKey: context.idempotencyKey } : {}),
    ...(context.phase ? { phase: context.phase } : {}),
  };

  if (error instanceof TypeError) {
    return new AppAgentError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      retryable: false,
      userMessage: redactSecrets(error.message || "Invalid request input."),
      diagnostic: baseDiagnostic,
      cause: error,
    });
  }

  if (error instanceof AgentProtocolError) {
    return new AppAgentError({
      code: "PROTOCOL_ERROR",
      httpStatus: 502,
      retryable: Boolean(context.isReadOnly),
      userMessage:
        "Received an unexpected response format from fal Agent. Check status before starting a new request.",
      diagnostic: baseDiagnostic,
      cause: error,
    });
  }

  if (error instanceof AgentRequestError) {
    const safeMsg = redactSecrets(error.message || "");
    const responseId = error.responseId ?? context.responseId;
    const diagnostic: Partial<AppAgentErrorDiagnostic> = {
      ...baseDiagnostic,
      ...(responseId ? { responseId } : {}),
      ...(error.idempotencyKey ? { idempotencyKey: error.idempotencyKey } : {}),
      ...(error.status !== undefined ? { upstreamStatus: error.status } : {}),
      ...(error.lastResponse?.fal.phase ? { phase: error.lastResponse.fal.phase } : {}),
    };

    if (error.cause instanceof AgentProtocolError) {
      return new AppAgentError({
        code: "PROTOCOL_ERROR",
        httpStatus: 502,
        retryable: Boolean(context.isReadOnly),
        userMessage:
          "Received an unexpected response format from fal Agent. Check status before starting a new request.",
        diagnostic,
        cause: error,
      });
    }

    if (error.status === undefined && isTimeoutOrAbort(error.cause ?? error)) {
      return new AppAgentError({
        code: "TIMEOUT",
        httpStatus: 504,
        retryable: true,
        userMessage:
          "The request timed out before receiving confirmation. Stopping locally does not cancel fal execution — check status or retry safely with the same idempotency key.",
        diagnostic,
        cause: error,
      });
    }

    switch (error.status) {
      case 400:
      case 422:
        return new AppAgentError({
          code: "VALIDATION_ERROR",
          httpStatus: error.status,
          retryable: false,
          userMessage: safeMsg || "The request could not be accepted. Check your inputs and try again.",
          diagnostic,
          cause: error,
        });
      case 402:
        return new AppAgentError({
          code: "INSUFFICIENT_CREDITS",
          httpStatus: 402,
          retryable: false,
          userMessage:
            "Your fal account does not have sufficient credits for this generation. Add approved credits or switch back to mock mode.",
          diagnostic,
          cause: error,
        });
      case 401:
      case 403:
        if (isInsufficientCreditsMessage(safeMsg)) {
          return new AppAgentError({
            code: "INSUFFICIENT_CREDITS",
            httpStatus: 402,
            retryable: false,
            userMessage:
              "Your fal account does not have sufficient credits for this generation. Add approved credits or switch back to mock mode.",
            diagnostic,
            cause: error,
          });
        }
        return new AppAgentError({
          code: "AUTH_ERROR",
          httpStatus: error.status,
          retryable: false,
          userMessage:
            "fal Agent rejected the credentials or account permissions. Verify FAL_KEY and Agent access settings.",
          diagnostic,
          cause: error,
        });
      case 404:
        return new AppAgentError({
          code: "NOT_FOUND",
          httpStatus: 404,
          retryable: false,
          userMessage: "The requested agent resource could not be found.",
          diagnostic,
          cause: error,
        });
      case 409:
        if (/idempoten/i.test(safeMsg)) {
          return new AppAgentError({
            code: "IDEMPOTENCY_CONFLICT",
            httpStatus: 409,
            retryable: false,
            userMessage:
              "This retry key was already used with different request inputs. Start a fresh request only after confirming the prior task status.",
            diagnostic,
            cause: error,
          });
        }
        return new AppAgentError({
          code: "CONFLICT",
          httpStatus: 409,
          retryable: false,
          userMessage:
            "The task state changed before this action completed. Refresh the current state and try again.",
          diagnostic,
          cause: error,
        });
      case 410:
        return new AppAgentError({
          code: "GONE",
          httpStatus: 410,
          retryable: false,
          userMessage: "This response is no longer retained by fal Agent.",
          diagnostic,
          cause: error,
        });
      case 429:
        return new AppAgentError({
          code: "RATE_LIMITED",
          httpStatus: 429,
          retryable: true,
          userMessage: "Rate limit reached. Wait briefly before retrying.",
          diagnostic,
          cause: error,
        });
      default:
        if (error.status !== undefined && error.status >= 500) {
          return new AppAgentError({
            code: "PROVIDER_UNAVAILABLE",
            httpStatus: 502,
            retryable: true,
            userMessage:
              "fal Agent is temporarily unavailable. Check task status before submitting a new request.",
            diagnostic,
            cause: error,
          });
        }
        return new AppAgentError({
          code: "PROVIDER_UNAVAILABLE",
          httpStatus: 502,
          retryable: true,
          userMessage:
            "Could not reach fal Agent reliably. If you submitted a task, check status or retry with the same idempotency key.",
          diagnostic,
          cause: error,
        });
    }
  }

  if (isTimeoutOrAbort(error)) {
    return new AppAgentError({
      code: "TIMEOUT",
      httpStatus: 504,
      retryable: true,
      userMessage:
        "The request timed out before receiving confirmation. Stopping locally does not cancel server execution.",
      diagnostic: baseDiagnostic,
      cause: error,
    });
  }

  return new AppAgentError({
    code: "UNKNOWN_ERROR",
    httpStatus: 500,
    retryable: false,
    userMessage: "An unexpected server error occurred.",
    diagnostic: baseDiagnostic,
    cause: error,
  });
}

export function classifyExecutionFailure(
  failure: AgentFailure | null,
): { code: AppAgentErrorCode; message: string } | null {
  if (!failure) {
    return null;
  }
  const safeMsg = redactSecrets(failure.message || "Agent execution failed.");
  if (isInsufficientCreditsMessage(safeMsg) || /credit|balance|quota/i.test(failure.code)) {
    return {
      code: "INSUFFICIENT_CREDITS",
      message: safeMsg,
    };
  }
  return {
    code: "EXECUTION_FAILED",
    message: safeMsg,
  };
}
