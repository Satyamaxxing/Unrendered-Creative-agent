import { assertServerRuntime } from "../agent/config";
import { AppAgentError, redactSecrets } from "../agent/errors";

export type RedisCommand = Array<string | number>;

export interface UpstashKvClient {
  readonly kind: "upstash";
  command<T = unknown>(cmd: RedisCommand): Promise<T>;
  pipeline(commands: RedisCommand[]): Promise<unknown[]>;
  eval<T = unknown>(script: string, keys: string[], args: Array<string | number>): Promise<T>;
}

const DEFAULT_UPSTASH_TIMEOUT_MS = 5_000;

export function storageUnavailableError(
  message = "Shared session storage is temporarily unavailable. Retry shortly — no new generation was started.",
  cause?: unknown,
): AppAgentError {
  return new AppAgentError({
    code: "STORAGE_UNAVAILABLE",
    httpStatus: 503,
    retryable: true,
    userMessage: message,
    ...(cause !== undefined ? { cause } : {}),
  });
}

function validateUpstashUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppAgentError({
      code: "INVALID_CONFIG",
      httpStatus: 500,
      retryable: false,
      userMessage: "UPSTASH_REDIS_REST_URL must be a valid https URL.",
    });
  }
  if (parsed.protocol !== "https:") {
    throw new AppAgentError({
      code: "INVALID_CONFIG",
      httpStatus: 500,
      retryable: false,
      userMessage: "UPSTASH_REDIS_REST_URL must use https.",
    });
  }
  return trimmed;
}

/**
 * Minimal zero-dependency client for the Upstash Redis REST API.
 * Uses stateless HTTPS POST requests suited for Vercel serverless functions.
 */
export function createUpstashKvClient(params: {
  url: string;
  token: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): UpstashKvClient {
  assertServerRuntime("src/lib/storage/upstash-kv.ts");

  const baseUrl = validateUpstashUrl(params.url);
  const token = params.token.trim();
  if (!token) {
    throw new AppAgentError({
      code: "INVALID_CONFIG",
      httpStatus: 500,
      retryable: false,
      userMessage: "UPSTASH_REDIS_REST_TOKEN is required when Upstash Redis is configured.",
    });
  }

  const timeoutMs = params.timeoutMs ?? DEFAULT_UPSTASH_TIMEOUT_MS;
  const fetchFn = params.fetchImpl ?? fetch;

  async function postJson(path: string, body: unknown): Promise<unknown> {
    let res: Response;
    try {
      res = await fetchFn(`${baseUrl}${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw storageUnavailableError(undefined, error);
    }

    if (!res.ok) {
      throw storageUnavailableError(
        `Shared session storage returned HTTP ${res.status}. Retry shortly — no new generation was started.`,
      );
    }

    try {
      return await res.json();
    } catch (error) {
      throw storageUnavailableError(undefined, error);
    }
  }

  function unwrapResult<T>(entry: unknown): T {
    if (!entry || typeof entry !== "object") {
      throw storageUnavailableError();
    }
    const obj = entry as { result?: T; error?: string };
    if (obj.error) {
      const safe = redactSecrets(String(obj.error)).replaceAll(token, "[REDACTED]");
      throw storageUnavailableError(
        `Shared session storage error (${safe.slice(0, 60)}). Retry shortly.`,
      );
    }
    return obj.result as T;
  }

  return {
    kind: "upstash",

    async command<T = unknown>(cmd: RedisCommand): Promise<T> {
      const payload = await postJson("", cmd);
      return unwrapResult<T>(payload);
    },

    async pipeline(commands: RedisCommand[]): Promise<unknown[]> {
      if (commands.length === 0) return [];
      const payload = await postJson("/pipeline", commands);
      if (!Array.isArray(payload)) {
        throw storageUnavailableError();
      }
      return payload.map((item) => unwrapResult(item));
    },

    async eval<T = unknown>(
      script: string,
      keys: string[],
      args: Array<string | number>,
    ): Promise<T> {
      return this.command<T>(["EVAL", script, keys.length, ...keys, ...args]);
    },
  };
}
