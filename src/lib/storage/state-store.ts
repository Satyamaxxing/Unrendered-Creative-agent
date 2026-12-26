import { randomBytes } from "node:crypto";
import { assertServerRuntime } from "../agent/config";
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
const STORE_INSTANCE_KEY = "unrendered:store_instance_id";

const KEY_PREFIX = "unrendered";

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
  readonly isPersistent: boolean;
  readonly ownership: AsyncOwnershipStore;
  readonly idempotency: AsyncIdempotencyLedger;
  readonly rateLimits: AsyncRateLimiter;
  readonly mockKv: MockKvAdapter | null;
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

export function createUpstashStateStore(kv: UpstashKvClient): SharedStateStore {
  const ownership: AsyncOwnershipStore = {
    isEphemeral: false,

    async getInstanceId(): Promise<string> {
      const candidate = `up_${randomBytes(8).toString("hex")}`;
      await kv.command(["SET", STORE_INSTANCE_KEY, candidate, "NX"]);
      const current = await kv.command<string | null>(["GET", STORE_INSTANCE_KEY]);
      if (!current) {
        throw storageUnavailableError();
      }
      return current;
    },

    async touchSession(sessionId: string): Promise<void> {
      await kv.command([
        "SET",
        `${KEY_PREFIX}:own:sess:${sessionId}`,
        "1",
        "EX",
        OWNERSHIP_TTL_SECONDS,
      ]);
    },

    async registerConversation(
      sessionId: string,
      conversationId: string,
    ): Promise<void> {
      const convKey = `${KEY_PREFIX}:own:conv:${sessionId}`;
      await kv.pipeline([
        ["SET", `${KEY_PREFIX}:own:sess:${sessionId}`, "1", "EX", OWNERSHIP_TTL_SECONDS],
        ["SADD", convKey, conversationId],
        ["EXPIRE", convKey, OWNERSHIP_TTL_SECONDS],
      ]);
    },

    async registerResponse(
      sessionId: string,
      responseId: string,
      conversationId?: string,
    ): Promise<void> {
      const respKey = `${KEY_PREFIX}:own:resp:${sessionId}`;
      const cmds: Array<Array<string | number>> = [
        ["SET", `${KEY_PREFIX}:own:sess:${sessionId}`, "1", "EX", OWNERSHIP_TTL_SECONDS],
        ["SADD", respKey, responseId],
        ["EXPIRE", respKey, OWNERSHIP_TTL_SECONDS],
      ];
      if (conversationId) {
        const convKey = `${KEY_PREFIX}:own:conv:${sessionId}`;
        cmds.push(["SADD", convKey, conversationId]);
        cmds.push(["EXPIRE", convKey, OWNERSHIP_TTL_SECONDS]);
      }
      await kv.pipeline(cmds);
    },

    async registerArtifacts(
      sessionId: string,
      artifactIds: string[],
    ): Promise<void> {
      const filtered = artifactIds.filter(Boolean);
      if (filtered.length === 0) return;
      const artKey = `${KEY_PREFIX}:own:art:${sessionId}`;
      await kv.pipeline([
        ["SET", `${KEY_PREFIX}:own:sess:${sessionId}`, "1", "EX", OWNERSHIP_TTL_SECONDS],
        ["SADD", artKey, ...filtered],
        ["EXPIRE", artKey, OWNERSHIP_TTL_SECONDS],
      ]);
    },

    async ownsConversation(
      sessionId: string,
      conversationId: string,
    ): Promise<boolean> {
      const res = await kv.command<number>([
        "SISMEMBER",
        `${KEY_PREFIX}:own:conv:${sessionId}`,
        conversationId,
      ]);
      return Number(res) === 1;
    },

    async ownsResponse(sessionId: string, responseId: string): Promise<boolean> {
      const res = await kv.command<number>([
        "SISMEMBER",
        `${KEY_PREFIX}:own:resp:${sessionId}`,
        responseId,
      ]);
      return Number(res) === 1;
    },

    async ownsArtifact(sessionId: string, artifactId: string): Promise<boolean> {
      const res = await kv.command<number>([
        "SISMEMBER",
        `${KEY_PREFIX}:own:art:${sessionId}`,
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
        [`${KEY_PREFIX}:idem:${providerKey}`],
        [payloadHash, JSON.stringify(freshRecord), IDEMPOTENCY_TTL_SECONDS],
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
        [`${KEY_PREFIX}:idem:${providerKey}`],
        [responseId, conversationId ?? "", Date.now(), IDEMPOTENCY_TTL_SECONDS],
      );
    },

    async markUncertain(providerKey: string): Promise<void> {
      await kv.eval(
        LUA_IDEMPOTENCY_MARK_UNCERTAIN,
        [`${KEY_PREFIX}:idem:${providerKey}`],
        [Date.now(), IDEMPOTENCY_TTL_SECONDS],
      );
    },

    async releaseRejected(providerKey: string): Promise<void> {
      await kv.eval(
        LUA_IDEMPOTENCY_RELEASE_REJECTED,
        [`${KEY_PREFIX}:idem:${providerKey}`],
        [],
      );
    },

    async claimStaleInFlight(
      providerKey: string,
      staleAfterMs: number,
    ): Promise<boolean> {
      const res = await kv.eval<number>(
        LUA_IDEMPOTENCY_CLAIM_STALE,
        [`${KEY_PREFIX}:idem:${providerKey}`],
        [Date.now(), staleAfterMs, IDEMPOTENCY_TTL_SECONDS],
      );
      return Number(res) === 1;
    },

    async get(providerKey: string): Promise<IdempotencyRecord | undefined> {
      const raw = await kv.command<string | null>([
        "GET",
        `${KEY_PREFIX}:idem:${providerKey}`,
      ]);
      if (!raw) return undefined;
      try {
        return JSON.parse(raw) as IdempotencyRecord;
      } catch {
        throw storageUnavailableError();
      }
    },
  };

  const rateLimits: AsyncRateLimiter = {
    isPersistent: true,

    async check(params): Promise<RateCheckResult> {
      const res = await kv.eval(
        LUA_RATE_LIMIT,
        [`${KEY_PREFIX}:rl:${params.bucket}:${params.key}`],
        [params.maxRequests, params.windowSeconds, params.consume ? "consume" : "peek"],
      );
      return parseRateTuple(res);
    },

    async reset(bucket: string, key: string): Promise<void> {
      await kv.command(["DEL", `${KEY_PREFIX}:rl:${bucket}:${key}`]);
    },
  };

  const mockKv: MockKvAdapter = {
    async getJson<T>(key: string): Promise<T | null> {
      const raw = await kv.command<string | null>(["GET", `${KEY_PREFIX}:mock:${key}`]);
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
      ttlSeconds = MOCK_STATE_TTL_SECONDS,
    ): Promise<void> {
      await kv.command([
        "SET",
        `${KEY_PREFIX}:mock:${key}`,
        JSON.stringify(value),
        "EX",
        ttlSeconds,
      ]);
    },

    async setJsonNx(
      key: string,
      value: unknown,
      ttlSeconds = MOCK_STATE_TTL_SECONDS,
    ): Promise<boolean> {
      const res = await kv.command<string | null>([
        "SET",
        `${KEY_PREFIX}:mock:${key}`,
        JSON.stringify(value),
        "EX",
        ttlSeconds,
        "NX",
      ]);
      return res === "OK";
    },

    async incr(key: string): Promise<number> {
      const next = await kv.command<number>(["INCR", `${KEY_PREFIX}:mock:${key}`]);
      return Number(next);
    },
  };

  return {
    kind: "upstash",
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
  now?: () => number;
}): SharedStateStore {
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

  if (hasUrl && hasToken && upstashUrl && upstashToken) {
    const cacheKey = `${upstashUrl}|${upstashToken.slice(0, 8)}|${upstashToken.length}`;
    if (globalForStateStore.__unrenderedUpstashStore?.cacheKey === cacheKey) {
      return globalForStateStore.__unrenderedUpstashStore.store;
    }
    const kv = createUpstashKvClient({ url: upstashUrl, token: upstashToken });
    const store = createUpstashStateStore(kv);
    globalForStateStore.__unrenderedUpstashStore = { cacheKey, store };
    return store;
  }

  if (onVercel || (isProd && allowMemoryRaw !== "true")) {
    throw storageUnavailableError(
      "Persistent shared storage (Upstash Redis) is not configured for this production environment.",
    );
  }

  if (!globalForStateStore.__unrenderedMemoryStore) {
    globalForStateStore.__unrenderedMemoryStore = createMemoryStateStore();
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
