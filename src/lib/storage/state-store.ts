import { randomBytes } from "node:crypto";
import {
  assertServerRuntime,
  resolveAgentMode,
  type AgentMode,
} from "../agent/config";
import { AppAgentError } from "../agent/errors";
import {
  IdempotencyLedger,
  type IdempotencyBeginResult,
  type IdempotencyRecord,
} from "../security/idempotency";
import { SlidingWindowRateLimiter } from "../security/rate-limit";
import { SessionOwnershipStore } from "../security/session";
import {
  createUpstashKvClient,
  storageUnavailableError,
  type UpstashKvClient,
} from "./upstash-kv";

const OWNERSHIP_TTL_SECONDS = 24 * 60 * 60;
const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60;
const MOCK_STATE_TTL_SECONDS = 24 * 60 * 60;
const FIFTEEN_MINUTES_SECONDS = 15 * 60;
const ONE_HOUR_SECONDS = 60 * 60;
const DEFAULT_KEY_PREFIX = "unrendered";

// Atomic Lua scripts executed server-side in Upstash Redis.
const LUA_IDEMPOTENCY_BEGIN = `
local raw = redis.call('GET', KEYS[1])
if not raw then
  redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
  return {'NEW', ARGV[2]}
end
local ok, rec = pcall(cjson.decode, raw)
if not ok or type(rec) ~= 'table' then
  return {'CORRUPT', ''}
end
if rec.payloadHash ~= ARGV[1] then
  return {'CONFLICT', rec.responseId or ''}
end
return {'EXISTING', raw}
`;

const LUA_IDEMPOTENCY_MARK_ACCEPTED = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local ok, rec = pcall(cjson.decode, raw)
if not ok or type(rec) ~= 'table' then return 0 end
rec.status = 'accepted'
rec.responseId = ARGV[1]
if ARGV[2] ~= '' then
  rec.conversationId = ARGV[2]
end
rec.updatedAt = tonumber(ARGV[3])
redis.call('SET', KEYS[1], cjson.encode(rec), 'EX', ARGV[4])
return 1
`;

const LUA_IDEMPOTENCY_MARK_UNCERTAIN = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local ok, rec = pcall(cjson.decode, raw)
if not ok or type(rec) ~= 'table' then return 0 end
rec.status = 'uncertain'
rec.updatedAt = tonumber(ARGV[1])
redis.call('SET', KEYS[1], cjson.encode(rec), 'EX', ARGV[2])
return 1
`;

const LUA_IDEMPOTENCY_RELEASE_REJECTED = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local ok, rec = pcall(cjson.decode, raw)
if not ok or type(rec) ~= 'table' then return 0 end
if rec.status ~= 'in_flight' then return 0 end
redis.call('DEL', KEYS[1])
return 1
`;

// Compare-and-swap claim of a stale in_flight record so only one instance retries.
const LUA_IDEMPOTENCY_CLAIM_STALE = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local ok, rec = pcall(cjson.decode, raw)
if not ok or type(rec) ~= 'table' then return 0 end
if rec.status ~= 'in_flight' then return 0 end
local now = tonumber(ARGV[1])
local staleMs = tonumber(ARGV[2])
if (now - tonumber(rec.updatedAt or 0)) < staleMs then return 0 end
rec.updatedAt = now
redis.call('SET', KEYS[1], cjson.encode(rec), 'EX', ARGV[3])
return 1
`;

const LUA_RATE_LIMIT = `
local maxReq = tonumber(ARGV[1])
local windowSec = tonumber(ARGV[2])
local mode = ARGV[3]
local current = redis.call('GET', KEYS[1])
if current and tonumber(current) >= maxReq then
  local ttl = redis.call('TTL', KEYS[1])
  if ttl < 1 then ttl = 1 end
  return {0, ttl}
end
if mode == 'peek' then
  return {1, 0}
end
local nextVal = redis.call('INCR', KEYS[1])
if nextVal == 1 or redis.call('TTL', KEYS[1]) < 0 then
  redis.call('EXPIRE', KEYS[1], windowSec)
end
return {1, 0}
`;

export interface RateCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface AsyncOwnershipStore {
  readonly isEphemeral: boolean;
  getInstanceId(): Promise<string>;
  touchSession(sessionId: string): Promise<void>;
  registerConversation(sessionId: string, conversationId: string): Promise<void>;
  registerResponse(
    sessionId: string,
    responseId: string,
    conversationId?: string,
  ): Promise<void>;
  registerArtifacts(sessionId: string, artifactIds: string[]): Promise<void>;
  ownsConversation(sessionId: string, conversationId: string): Promise<boolean>;
  ownsResponse(sessionId: string, responseId: string): Promise<boolean>;
  ownsArtifact(sessionId: string, artifactId: string): Promise<boolean>;
}

export interface AsyncIdempotencyLedger {
  readonly isEphemeral: boolean;
  begin(providerKey: string, payloadHash: string): Promise<IdempotencyBeginResult>;
  markAccepted(
    providerKey: string,
    responseId: string,
    conversationId?: string,
  ): Promise<void>;
  markUncertain(providerKey: string): Promise<void>;
  releaseRejected(providerKey: string): Promise<void>;
  claimStaleInFlight(providerKey: string, staleAfterMs: number): Promise<boolean>;
  get(providerKey: string): Promise<IdempotencyRecord | undefined>;
}

export interface AsyncRateLimiter {
  readonly isPersistent: boolean;
  check(params: {
    bucket: string;
    key: string;
    maxRequests: number;
    windowSeconds: number;
    consume: boolean;
  }): Promise<RateCheckResult>;
  reset(bucket: string, key: string): Promise<void>;
}

export interface MockKvAdapter {
  getJson<T>(key: string): Promise<T | null>;
  setJson(key: string, value: unknown, ttlSeconds?: number): Promise<void>;
  setJsonNx(key: string, value: unknown, ttlSeconds?: number): Promise<boolean>;
  incr(key: string): Promise<number>;
}

export interface SharedStateStore {
  readonly kind: "memory" | "upstash";
  readonly namespace: AgentMode;
  readonly isPersistent: boolean;
  readonly ownership: AsyncOwnershipStore;
  readonly idempotency: AsyncIdempotencyLedger;
  readonly rateLimits: AsyncRateLimiter;
  readonly mockKv: MockKvAdapter | null;
}

export interface UpstashStateStoreOptions {
  namespace?: AgentMode;
  keyPrefix?: string;
  ttlSeconds?: number;
}

export function isVercelHosted(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (
    env.VERCEL === "1" ||
    env.VERCEL === "true" ||
    Boolean(env.VERCEL_ENV?.trim())
  );
}

function createIdempotencyConflict(
  providerKey: string,
  responseId?: string,
): AppAgentError {
  return new AppAgentError({
    code: "IDEMPOTENCY_CONFLICT",
    httpStatus: 409,
    retryable: false,
    userMessage:
      "This idempotency key was already used with different request inputs. Check prior task status before starting a new request.",
    diagnostic: {
      idempotencyKey: providerKey,
      ...(responseId ? { responseId } : {}),
    },
  });
}

function parseRateTuple(result: unknown): RateCheckResult {
  if (!Array.isArray(result) || result.length < 2) {
    throw storageUnavailableError();
  }
  const allowed = Number(result[0]) === 1;
  const retryAfterSeconds = allowed ? 0 : Math.max(1, Number(result[1]) || 1);
  return { allowed, retryAfterSeconds };
}

export function createUpstashStateStore(
  kv: UpstashKvClient,
  options: UpstashStateStoreOptions = {},
): SharedStateStore {
  const namespace: AgentMode = options.namespace ?? "mock";
  const keyPrefix = options.keyPrefix?.trim() || DEFAULT_KEY_PREFIX;
  const nsPrefix = `${keyPrefix}:${namespace}`;
  const storeInstanceKey = `${nsPrefix}:store_instance_id`;
  const ownTtl = options.ttlSeconds ?? OWNERSHIP_TTL_SECONDS;
  const idemTtl = options.ttlSeconds ?? IDEMPOTENCY_TTL_SECONDS;
  const mockTtl = options.ttlSeconds ?? MOCK_STATE_TTL_SECONDS;

  const ownership: AsyncOwnershipStore = {
    isEphemeral: false,

    async getInstanceId(): Promise<string> {
      const candidate = `up_${namespace}_${randomBytes(8).toString("hex")}`;
      await kv.command(["SET", storeInstanceKey, candidate, "NX"]);
      const current = await kv.command<string | null>(["GET", storeInstanceKey]);
      if (!current) {
        throw storageUnavailableError();
      }
      return current;
    },

    async touchSession(sessionId: string): Promise<void> {
      await kv.command([
        "SET",
        `${nsPrefix}:own:sess:${sessionId}`,
        "1",
        "EX",
        ownTtl,
      ]);
    },

    async registerConversation(
      sessionId: string,
      conversationId: string,
    ): Promise<void> {
      const convKey = `${nsPrefix}:own:conv:${sessionId}`;
      await kv.pipeline([
        ["SET", `${nsPrefix}:own:sess:${sessionId}`, "1", "EX", ownTtl],
        ["SADD", convKey, conversationId],
        ["EXPIRE", convKey, ownTtl],
      ]);
    },

    async registerResponse(
      sessionId: string,
      responseId: string,
      conversationId?: string,
    ): Promise<void> {
      const respKey = `${nsPrefix}:own:resp:${sessionId}`;
      const cmds: Array<Array<string | number>> = [
        ["SET", `${nsPrefix}:own:sess:${sessionId}`, "1", "EX", ownTtl],
        ["SADD", respKey, responseId],
        ["EXPIRE", respKey, ownTtl],
      ];
      if (conversationId) {
        const convKey = `${nsPrefix}:own:conv:${sessionId}`;
        cmds.push(["SADD", convKey, conversationId]);
        cmds.push(["EXPIRE", convKey, ownTtl]);
      }
      await kv.pipeline(cmds);
    },

    async registerArtifacts(
      sessionId: string,
      artifactIds: string[],
    ): Promise<void> {
      const filtered = artifactIds.filter(Boolean);
      if (filtered.length === 0) return;
      const artKey = `${nsPrefix}:own:art:${sessionId}`;
      await kv.pipeline([
        ["SET", `${nsPrefix}:own:sess:${sessionId}`, "1", "EX", ownTtl],
        ["SADD", artKey, ...filtered],
        ["EXPIRE", artKey, ownTtl],
      ]);
    },

    async ownsConversation(
      sessionId: string,
      conversationId: string,
    ): Promise<boolean> {
      const res = await kv.command<number>([
        "SISMEMBER",
        `${nsPrefix}:own:conv:${sessionId}`,
        conversationId,
      ]);
      return Number(res) === 1;
    },

    async ownsResponse(sessionId: string, responseId: string): Promise<boolean> {
      const res = await kv.command<number>([
        "SISMEMBER",
        `${nsPrefix}:own:resp:${sessionId}`,
        responseId,
      ]);
      return Number(res) === 1;
    },

    async ownsArtifact(sessionId: string, artifactId: string): Promise<boolean> {
      const res = await kv.command<number>([
        "SISMEMBER",
        `${nsPrefix}:own:art:${sessionId}`,
        artifactId,
      ]);
      return Number(res) === 1;
    },
  };

  const idempotency: AsyncIdempotencyLedger = {
    isEphemeral: false,

    async begin(
      providerKey: string,
      payloadHash: string,
    ): Promise<IdempotencyBeginResult> {
      const now = Date.now();
      const freshRecord: IdempotencyRecord = {
        providerKey,
        payloadHash,
        status: "in_flight",
        createdAt: now,
        updatedAt: now,
      };
      const result = await kv.eval<string[]>(
        LUA_IDEMPOTENCY_BEGIN,
        [`${nsPrefix}:idem:${providerKey}`],
        [payloadHash, JSON.stringify(freshRecord), idemTtl],
      );
      if (!Array.isArray(result) || result.length < 2) {
        throw storageUnavailableError();
      }
      const outcome = String(result[0]);
      if (outcome === "NEW") {
        return { outcome: "new", record: freshRecord };
      }
      if (outcome === "CONFLICT") {
        const respId = result[1] ? String(result[1]) : undefined;
        throw createIdempotencyConflict(providerKey, respId);
      }
      if (outcome === "EXISTING") {
        try {
          const parsed = JSON.parse(String(result[1])) as IdempotencyRecord;
          return { outcome: "existing", record: parsed };
        } catch {
          throw storageUnavailableError();
        }
      }
      throw storageUnavailableError();
    },

    async markAccepted(
      providerKey: string,
      responseId: string,
      conversationId?: string,
    ): Promise<void> {
      await kv.eval(
        LUA_IDEMPOTENCY_MARK_ACCEPTED,
        [`${nsPrefix}:idem:${providerKey}`],
        [responseId, conversationId ?? "", Date.now(), idemTtl],
      );
    },

    async markUncertain(providerKey: string): Promise<void> {
      await kv.eval(
        LUA_IDEMPOTENCY_MARK_UNCERTAIN,
        [`${nsPrefix}:idem:${providerKey}`],
        [Date.now(), idemTtl],
      );
    },

    async releaseRejected(providerKey: string): Promise<void> {
      await kv.eval(
        LUA_IDEMPOTENCY_RELEASE_REJECTED,
        [`${nsPrefix}:idem:${providerKey}`],
        [],
      );
    },

    async claimStaleInFlight(
      providerKey: string,
      staleAfterMs: number,
    ): Promise<boolean> {
      const res = await kv.eval<number>(
        LUA_IDEMPOTENCY_CLAIM_STALE,
        [`${nsPrefix}:idem:${providerKey}`],
        [Date.now(), staleAfterMs, idemTtl],
      );
      return Number(res) === 1;
    },

    async get(providerKey: string): Promise<IdempotencyRecord | undefined> {
      const raw = await kv.command<string | null>([
        "GET",
        `${nsPrefix}:idem:${providerKey}`,
      ]);
      if (!raw) return undefined;
      try {
        return JSON.parse(raw) as IdempotencyRecord;
      } catch {
        throw storageUnavailableError();
      }
    },
  };

  function rateLimitRedisKey(bucket: string, key: string): string {
    // Login brute-force protection is shared across modes; generation limits isolate per mode.
    if (bucket.startsWith("login_")) {
      return `${keyPrefix}:auth:rl:${bucket}:${key}`;
    }
    return `${nsPrefix}:rl:${bucket}:${key}`;
  }

  const rateLimits: AsyncRateLimiter = {
    isPersistent: true,

    async check(params): Promise<RateCheckResult> {
      const res = await kv.eval(
        LUA_RATE_LIMIT,
        [rateLimitRedisKey(params.bucket, params.key)],
        [params.maxRequests, params.windowSeconds, params.consume ? "consume" : "peek"],
      );
      return parseRateTuple(res);
    },

    async reset(bucket: string, key: string): Promise<void> {
      await kv.command(["DEL", rateLimitRedisKey(bucket, key)]);
    },
  };

  // Live mode never exposes mockKv so live traffic cannot read or write mock artifacts.
  const mockKv: MockKvAdapter | null =
    namespace === "mock"
      ? {
          async getJson<T>(key: string): Promise<T | null> {
            const raw = await kv.command<string | null>([
              "GET",
              `${nsPrefix}:mock:${key}`,
            ]);
            if (!raw) return null;
            try {
              return JSON.parse(raw) as T;
            } catch {
              return null;
            }
          },

          async setJson(
            key: string,
            value: unknown,
            ttlSeconds = mockTtl,
          ): Promise<void> {
            await kv.command([
              "SET",
              `${nsPrefix}:mock:${key}`,
              JSON.stringify(value),
              "EX",
              ttlSeconds,
            ]);
          },

          async setJsonNx(
            key: string,
            value: unknown,
            ttlSeconds = mockTtl,
          ): Promise<boolean> {
            const res = await kv.command<string | null>([
              "SET",
              `${nsPrefix}:mock:${key}`,
              JSON.stringify(value),
              "EX",
              ttlSeconds,
              "NX",
            ]);
            return res === "OK";
          },

          async incr(key: string): Promise<number> {
            const next = await kv.command<number>([
              "INCR",
              `${nsPrefix}:mock:${key}`,
            ]);
            return Number(next);
          },
        }
      : null;

  return {
    kind: "upstash",
    namespace,
    isPersistent: true,
    ownership,
    idempotency,
    rateLimits,
    mockKv,
  };
}

export function createMemoryStateStore(options?: {
  ownershipStore?: SessionOwnershipStore;
  idempotencyLedger?: IdempotencyLedger;
  namespace?: AgentMode;
  now?: () => number;
}): SharedStateStore {
  const namespace: AgentMode = options?.namespace ?? "mock";
  const ownershipStore = options?.ownershipStore ?? new SessionOwnershipStore();
  const ledger = options?.idempotencyLedger ?? new IdempotencyLedger();
  const nowFn = options?.now ?? (() => Date.now());
  const limiters = new Map<string, SlidingWindowRateLimiter>();

  function getLimiter(bucket: string, maxRequests: number, windowSeconds: number) {
    const cacheKey = `${bucket}:${maxRequests}:${windowSeconds}`;
    let existing = limiters.get(cacheKey);
    if (!existing) {
      existing = new SlidingWindowRateLimiter({
        maxRequests,
        windowMs: windowSeconds * 1_000,
        now: nowFn,
      });
      limiters.set(cacheKey, existing);
    }
    return existing;
  }

  const ownership: AsyncOwnershipStore = {
    isEphemeral: true,
    async getInstanceId() {
      return ownershipStore.instanceId;
    },
    async touchSession(sessionId: string) {
      ownershipStore.getOrCreateSession(sessionId);
    },
    async registerConversation(sessionId: string, conversationId: string) {
      ownershipStore.registerConversation(sessionId, conversationId);
    },
    async registerResponse(
      sessionId: string,
      responseId: string,
      conversationId?: string,
    ) {
      ownershipStore.registerResponse(sessionId, responseId, conversationId);
    },
    async registerArtifacts(sessionId: string, artifactIds: string[]) {
      ownershipStore.registerArtifacts(sessionId, artifactIds);
    },
    async ownsConversation(sessionId: string, conversationId: string) {
      return ownershipStore.ownsConversation(sessionId, conversationId);
    },
    async ownsResponse(sessionId: string, responseId: string) {
      return ownershipStore.ownsResponse(sessionId, responseId);
    },
    async ownsArtifact(sessionId: string, artifactId: string) {
      return ownershipStore.ownsArtifact(sessionId, artifactId);
    },
  };

  const idempotency: AsyncIdempotencyLedger = {
    isEphemeral: true,
    async begin(providerKey: string, payloadHash: string) {
      return ledger.begin(providerKey, payloadHash);
    },
    async markAccepted(
      providerKey: string,
      responseId: string,
      conversationId?: string,
    ) {
      ledger.markAccepted(providerKey, responseId, conversationId);
    },
    async markUncertain(providerKey: string) {
      ledger.markUncertain(providerKey);
    },
    async releaseRejected(providerKey: string) {
      ledger.releaseRejected(providerKey);
    },
    async claimStaleInFlight(providerKey: string, staleAfterMs: number) {
      const rec = ledger.get(providerKey);
      if (!rec || rec.status !== "in_flight") return false;
      if (nowFn() - rec.updatedAt < staleAfterMs) return false;
      ledger.markUncertain(providerKey);
      return true;
    },
    async get(providerKey: string) {
      return ledger.get(providerKey);
    },
  };

  const rateLimits: AsyncRateLimiter = {
    isPersistent: false,
    async check(params) {
      const limiter = getLimiter(
        params.bucket,
        params.maxRequests,
        params.windowSeconds,
      );
      return params.consume ? limiter.consume(params.key) : limiter.peek(params.key);
    },
    async reset(bucket: string, key: string) {
      for (const [cacheKey, limiter] of limiters) {
        if (cacheKey.startsWith(`${bucket}:`)) {
          limiter.reset(key);
        }
      }
    },
  };

  return {
    kind: "memory",
    namespace,
    isPersistent: false,
    ownership,
    idempotency,
    rateLimits,
    mockKv: null,
  };
}

const globalForStateStore = globalThis as unknown as {
  __unrenderedMemoryStore?: SharedStateStore;
  __unrenderedUpstashStore?: { cacheKey: string; store: SharedStateStore };
};

/**
 * Resolves the active SharedStateStore.
 * - Hosted on Vercel (VERCEL=1 or VERCEL_ENV set): ALWAYS requires Upstash Redis;
 *   ALLOW_IN_MEMORY_STATE=true is rejected and never silently falls back.
 * - Production (NODE_ENV=production): requires Upstash Redis unless ALLOW_IN_MEMORY_STATE=true
 *   is set explicitly for offline local `next start` smoke testing.
 * - Local dev / tests: uses Upstash if configured, otherwise in-memory.
 */
export function resolveSharedStateStore(
  env: Record<string, string | undefined> = process.env,
): SharedStateStore {
  assertServerRuntime("src/lib/storage/state-store.ts");

  const upstashUrl = env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const hasUrl = Boolean(upstashUrl);
  const hasToken = Boolean(upstashToken);
  const onVercel = isVercelHosted(env);
  const isProd = env.NODE_ENV === "production";
  const allowMemoryRaw = env.ALLOW_IN_MEMORY_STATE?.trim().toLowerCase();

  if (allowMemoryRaw && allowMemoryRaw !== "true" && allowMemoryRaw !== "false") {
    throw new AppAgentError({
      code: "INVALID_CONFIG",
      httpStatus: 500,
      retryable: false,
      userMessage: 'ALLOW_IN_MEMORY_STATE must be "true" or "false".',
    });
  }

  if (onVercel && allowMemoryRaw === "true") {
    throw new AppAgentError({
      code: "INVALID_CONFIG",
      httpStatus: 500,
      retryable: false,
      userMessage:
        "In-memory state fallback is forbidden in hosted Vercel environments. Configure Upstash Redis.",
    });
  }

  if (hasUrl !== hasToken) {
    throw new AppAgentError({
      code: "INVALID_CONFIG",
      httpStatus: 500,
      retryable: false,
      userMessage:
        "Both UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be configured together.",
    });
  }

  const mode = resolveAgentMode(env);

  if (hasUrl && hasToken && upstashUrl && upstashToken) {
    const cacheKey = `${upstashUrl}|${upstashToken.slice(0, 8)}|${upstashToken.length}|${mode}`;
    if (globalForStateStore.__unrenderedUpstashStore?.cacheKey === cacheKey) {
      return globalForStateStore.__unrenderedUpstashStore.store;
    }
    const kv = createUpstashKvClient({ url: upstashUrl, token: upstashToken });
    const store = createUpstashStateStore(kv, { namespace: mode });
    globalForStateStore.__unrenderedUpstashStore = { cacheKey, store };
    return store;
  }

  if (onVercel || (isProd && allowMemoryRaw !== "true")) {
    throw storageUnavailableError(
      "Persistent shared storage (Upstash Redis) is not configured for this production environment.",
    );
  }

  if (!globalForStateStore.__unrenderedMemoryStore) {
    globalForStateStore.__unrenderedMemoryStore = createMemoryStateStore({
      namespace: mode,
    });
  }
  return globalForStateStore.__unrenderedMemoryStore;
}

export function resetSharedStateStoreForTests(): void {
  globalForStateStore.__unrenderedMemoryStore = undefined;
  globalForStateStore.__unrenderedUpstashStore = undefined;
}

export const RATE_LIMIT_WINDOWS = {
  fifteenMinutesSeconds: FIFTEEN_MINUTES_SECONDS,
  oneHourSeconds: ONE_HOUR_SECONDS,
} as const;
