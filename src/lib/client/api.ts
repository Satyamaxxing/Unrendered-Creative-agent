import type { AgentMode } from "@/lib/agent/config";
import type { AgentResponseDto } from "@/lib/agent/dto";
import type { PersistedAnswerPayload, PersistedCreatePayload } from "./storage";

export interface SessionInitResponse {
  session: {
    initialized: boolean;
    recovered: boolean;
    storeInstanceId: string;
  };
  mode: AgentMode;
  sdkVersion: string;
  credentialsConfigured: boolean;
  liveVerified: boolean;
}

export interface ResponseMutationResult {
  response: AgentResponseDto;
  replayed: boolean;
  storeInstanceId: string;
}

export interface ResponseRetrieveResult {
  response: AgentResponseDto;
  storeInstanceId: string;
}

export class StudioApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;
  readonly isNetworkError: boolean;
  readonly responseId?: string;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    retryable: boolean;
    isNetworkError?: boolean;
    responseId?: string;
  }) {
    super(params.message);
    this.name = "StudioApiError";
    this.status = params.status;
    this.code = params.code;
    this.retryable = params.retryable;
    this.isNetworkError = Boolean(params.isNetworkError);
    this.responseId = params.responseId;
  }
}

async function parseErrorResponse(res: Response): Promise<StudioApiError> {
  try {
    const body = (await res.json()) as {
      error?: {
        code?: string;
        message?: string;
        retryable?: boolean;
        responseId?: string;
      };
    };
    return new StudioApiError({
      status: res.status,
      code: body.error?.code ?? "UNKNOWN_ERROR",
      message:
        body.error?.message ?? "The studio request could not be completed.",
      retryable: Boolean(body.error?.retryable),
      responseId: body.error?.responseId,
    });
  } catch {
    return new StudioApiError({
      status: res.status,
      code: "UNKNOWN_ERROR",
      message: "The server returned an unexpected response.",
      retryable: res.status >= 500,
    });
  }
}

async function studioFetch<T>(
  path: string,
  options: {
    method: "GET" | "POST";
    body?: unknown;
    storeInstanceId?: string | null;
    signal?: AbortSignal;
  },
): Promise<T> {
  const headers = new Headers();
  if (options.storeInstanceId) {
    headers.set("x-store-instance-id", options.storeInstanceId);
  }
  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(path, {
      method: options.method,
      headers,
      credentials: "same-origin",
      cache: "no-store",
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new StudioApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message:
        "Connection interrupted before confirmation was received. Your saved request can be retried safely.",
      retryable: true,
      isNetworkError: true,
    });
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  try {
    return (await res.json()) as T;
  } catch {
    throw new StudioApiError({
      status: res.status,
      code: "PROTOCOL_ERROR",
      message: "Received an unreadable response from the server.",
      retryable: true,
    });
  }
}

export function initStudioSession(signal?: AbortSignal): Promise<SessionInitResponse> {
  return studioFetch<SessionInitResponse>("/api/session", {
    method: "POST",
    signal,
  });
}

export function postLogout(): Promise<{ authenticated: boolean }> {
  return studioFetch<{ authenticated: boolean }>("/api/auth/logout", {
    method: "POST",
  });
}

export function postCreateResponse(params: {
  payload: PersistedCreatePayload;
  idempotencyKey: string;
  storeInstanceId: string;
  signal?: AbortSignal;
}): Promise<ResponseMutationResult> {
  return studioFetch<ResponseMutationResult>("/api/responses", {
    method: "POST",
    body: {
      ...params.payload,
      idempotencyKey: params.idempotencyKey,
    },
    storeInstanceId: params.storeInstanceId,
    signal: params.signal,
  });
}

export function getResponseSnapshot(params: {
  responseId: string;
  storeInstanceId: string;
  signal?: AbortSignal;
}): Promise<ResponseRetrieveResult> {
  return studioFetch<ResponseRetrieveResult>(
    `/api/responses/${encodeURIComponent(params.responseId)}`,
    {
      method: "GET",
      storeInstanceId: params.storeInstanceId,
      signal: params.signal,
    },
  );
}

export function postResponseAnswer(params: {
  responseId: string;
  payload: PersistedAnswerPayload;
  idempotencyKey: string;
  storeInstanceId: string;
  signal?: AbortSignal;
}): Promise<ResponseMutationResult> {
  return studioFetch<ResponseMutationResult>(
    `/api/responses/${encodeURIComponent(params.responseId)}/answer`,
    {
      method: "POST",
      body: {
        ...params.payload,
        idempotencyKey: params.idempotencyKey,
      },
      storeInstanceId: params.storeInstanceId,
      signal: params.signal,
    },
  );
}
