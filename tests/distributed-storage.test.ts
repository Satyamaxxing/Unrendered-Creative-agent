import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentResponseDto } from "@/lib/agent/dto";
import {
  createOrRecoverResponse,
  retrieveOwnedResponse,
} from "@/lib/agent/lifecycle";
import { createMockAgentGateway } from "@/lib/agent/mock-gateway";
import type { AgentGateway } from "@/lib/agent/types";
import { AppAgentError } from "@/lib/agent/errors";
import {
  checkNewGenerationLimitAsync,
  recordLoginFailureAsync,
  checkLoginAttemptLimitAsync,
} from "@/lib/security/rate-limit";
import {
  createUpstashStateStore,
  resetSharedStateStoreForTests,
  resolveSharedStateStore,
} from "@/lib/storage/state-store";
import {
  createUpstashKvClient,
  type RedisCommand,
} from "@/lib/storage/upstash-kv";
import { NextRequest } from "next/server";

/**
 * In-memory simulator of the Upstash Redis HTTP REST API supporting the exact
 * commands and Lua EVAL scripts used by UpstashStateStore.
 * Lets two independent store/gateway instances share one persistent Redis state.
 */
function createFakeUpstashServer() {
  const strings = new Map<string, { value: string; expiresAt: number | null }>();
  const sets = new Map<string, { members: Set<string>; expiresAt: number | null }>();
  let nowMs = Date.now();
  let failNext: { status?: number; throwNetwork?: boolean; redisError?: string } | null =
    null;

  function alive<T extends { expiresAt: number | null }>(
    map: Map<string, T>,
    key: string,
  ): T | undefined {
    const entry = map.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt !== null && entry.expiresAt <= nowMs) {
      map.delete(key);
      return undefined;
    }
    return entry;
  }

  function exec(cmd: RedisCommand): unknown {
    const op = String(cmd[0]).toUpperCase();
    if (op === "GET") {
      return alive(strings, String(cmd[1]))?.value ?? null;
    }
    if (op === "SET") {
      const key = String(cmd[1]);
      const value = String(cmd[2]);
      let exSeconds: number | null = null;
      let nx = false;
      for (let i = 3; i < cmd.length; i += 1) {
        const flag = String(cmd[i]).toUpperCase();
        if (flag === "EX") {
          exSeconds = Number(cmd[i + 1]);
          i += 1;
        } else if (flag === "NX") {
          nx = true;
        }
      }
      if (nx && alive(strings, key)) return null;
      strings.set(key, {
        value,
        expiresAt: exSeconds !== null ? nowMs + exSeconds * 1_000 : null,
      });
      return "OK";
    }
    if (op === "DEL") {
      const key = String(cmd[1]);
      const a = strings.delete(key);
      const b = sets.delete(key);
      return a || b ? 1 : 0;
    }
    if (op === "INCR") {
      const key = String(cmd[1]);
      const existing = alive(strings, key);
      const next = (existing ? Number(existing.value) : 0) + 1;
      strings.set(key, {
        value: String(next),
        expiresAt: existing?.expiresAt ?? null,
      });
      return next;
    }
    if (op === "TTL") {
      const key = String(cmd[1]);
      const entry = alive(strings, key) ?? alive(sets, key);
      if (!entry) return -2;
      if (entry.expiresAt === null) return -1;
      return Math.max(1, Math.ceil((entry.expiresAt - nowMs) / 1_000));
    }
    if (op === "EXPIRE") {
      const key = String(cmd[1]);
      const seconds = Number(cmd[2]);
      const entry = alive(strings, key) ?? alive(sets, key);
      if (!entry) return 0;
      entry.expiresAt = nowMs + seconds * 1_000;
      return 1;
    }
    if (op === "SADD") {
      const key = String(cmd[1]);
      let entry = alive(sets, key);
      if (!entry) {
        entry = { members: new Set(), expiresAt: null };
        sets.set(key, entry);
      }
      let added = 0;
      for (let i = 2; i < cmd.length; i += 1) {
        const member = String(cmd[i]);
        if (!entry.members.has(member)) {
          entry.members.add(member);
          added += 1;
        }
      }
      return added;
    }
    if (op === "SISMEMBER") {
      const key = String(cmd[1]);
      const member = String(cmd[2]);
      return alive(sets, key)?.members.has(member) ? 1 : 0;
    }
    if (op === "EVAL") {
      const script = String(cmd[1]);
      const numKeys = Number(cmd[2]);
      const keys = cmd.slice(3, 3 + numKeys).map(String);
      const args = cmd.slice(3 + numKeys).map(String);
      const key = keys[0]!;

      if (script.includes("'NEW'")) {
        const raw = alive(strings, key)?.value;
        if (!raw) {
          exec(["SET", key, args[1]!, "EX", Number(args[2])]);
          return ["NEW", args[1]!];
        }
        const rec = JSON.parse(raw) as { payloadHash: string; responseId?: string };
        if (rec.payloadHash !== args[0]) {
          return ["CONFLICT", rec.responseId ?? ""];
        }
        return ["EXISTING", raw];
      }
      if (script.includes("rec.status = 'accepted'")) {
        const raw = alive(strings, key)?.value;
        if (!raw) return 0;
        const rec = JSON.parse(raw) as Record<string, unknown>;
        rec.status = "accepted";
        rec.responseId = args[0];
        if (args[1]) rec.conversationId = args[1];
        rec.updatedAt = Number(args[2]);
        exec(["SET", key, JSON.stringify(rec), "EX", Number(args[3])]);
        return 1;
      }
      if (script.includes("rec.status = 'uncertain'")) {
        const raw = alive(strings, key)?.value;
        if (!raw) return 0;
        const rec = JSON.parse(raw) as Record<string, unknown>;
        rec.status = "uncertain";
        rec.updatedAt = Number(args[0]);
        exec(["SET", key, JSON.stringify(rec), "EX", Number(args[1])]);
        return 1;
      }
      if (script.includes("if rec.status ~= 'in_flight' then return 0 end\nredis.call('DEL'")) {
        const raw = alive(strings, key)?.value;
        if (!raw) return 0;
        const rec = JSON.parse(raw) as { status: string };
        if (rec.status !== "in_flight") return 0;
        strings.delete(key);
        return 1;
      }
      if (script.includes("staleMs")) {
        const raw = alive(strings, key)?.value;
        if (!raw) return 0;
        const rec = JSON.parse(raw) as { status: string; updatedAt?: number };
        if (rec.status !== "in_flight") return 0;
        const ts = Number(args[0]);
        const staleMs = Number(args[1]);
        if (ts - Number(rec.updatedAt ?? 0) < staleMs) return 0;
        rec.updatedAt = ts;
        exec(["SET", key, JSON.stringify(rec), "EX", Number(args[2])]);
        return 1;
      }
      if (script.includes("maxReq")) {
        const maxReq = Number(args[0]);
        const windowSec = Number(args[1]);
        const mode = args[2];
        const cur = alive(strings, key)?.value;
        if (cur !== undefined && Number(cur) >= maxReq) {
          const ttl = exec(["TTL", key]) as number;
          return [0, Math.max(1, ttl)];
        }
        if (mode === "peek") return [1, 0];
        const nextVal = exec(["INCR", key]) as number;
        if (nextVal === 1 || (exec(["TTL", key]) as number) < 0) {
          exec(["EXPIRE", key, windowSec]);
        }
        return [1, 0];
      }
      throw new Error(`Unsupported Lua script in fake Redis: ${script}`);
    }
    throw new Error(`Unsupported Redis command: ${op}`);
  }

  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    if (failNext) {
      const mode = failNext;
      failNext = null;
      if (mode.throwNetwork) throw new Error("ECONNRESET");
      if (mode.status) {
        return new Response("upstream failure", { status: mode.status });
      }
      if (mode.redisError) {
        return Response.json({ error: mode.redisError });
      }
    }
    const body = JSON.parse(String(init?.body ?? "[]"));
    if (url.endsWith("/pipeline")) {
      return Response.json(
        (body as RedisCommand[]).map((cmd) => ({ result: exec(cmd) })),
      );
    }
    return Response.json({ result: exec(body as RedisCommand) });
  };

  return {
    fetchImpl,
    flushAll() {
      strings.clear();
      sets.clear();
    },
    advanceTime(ms: number) {
      nowMs += ms;
    },
    failNextWith(cfg: { status?: number; throwNetwork?: boolean; redisError?: string }) {
      failNext = cfg;
    },
    forceRawSet(key: string, value: string) {
      strings.set(key, { value, expiresAt: nowMs + 86_400_000 });
    },
  };
}

function makeDto(overrides: Partial<AgentResponseDto> = {}): AgentResponseDto {
  return {
    id: "resp_shared_1",
    mode: "mock",
    status: "completed",
    conversationId: "conv_shared_1",
    phase: "finished",
    sequenceNumber: 2,
    isTerminal: true,
    isStopped: true,
    outputText: "Done",
    output: [],
    artifacts: [
      {
        id: "art_shared_1",
        kind: "media",
        mediaType: "image",
        revision: 1,
        producedBy: "op_1",
        isSimulated: true,
        files: [
          {
            role: "primary",
            url: "data:image/svg+xml;utf8,ok",
            mimeType: "image/svg+xml",
            urlExpiresAt: null,
          },
        ],
      },
    ],
    finalArtifacts: [],
    pendingInputs: [],
    pendingSubmission: null,
    activities: [],
    activatedSkills: [],
    modelUsage: null,
    usageCost: null,
    error: null,
    ...overrides,
  };
}

describe("distributed Upstash Redis state store and fail-closed production rules", () => {
  beforeEach(() => {
    resetSharedStateStoreForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetSharedStateStoreForTests();
  });

  it("fails closed on Vercel and production without silent in-memory fallback", () => {
    expect(() => resolveSharedStateStore({ VERCEL: "1" })).toThrow(/not configured/i);
    expect(() =>
      resolveSharedStateStore({ VERCEL: "1", ALLOW_IN_MEMORY_STATE: "true" }),
    ).toThrow(/forbidden/i);
    expect(() => resolveSharedStateStore({ NODE_ENV: "production" })).toThrow(
      /not configured/i,
    );
    expect(() =>
      resolveSharedStateStore({
        NODE_ENV: "test",
        UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
      }),
    ).toThrow(/together/i);
    expect(() =>
      resolveSharedStateStore({
        NODE_ENV: "test",
        UPSTASH_REDIS_REST_URL: "http://insecure.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "tok",
      }),
    ).toThrow(/https/i);
    expect(
      resolveSharedStateStore({ NODE_ENV: "test" }).kind,
    ).toBe("memory");
  });

  it("shares session ownership, concurrent dedup, lost-ack recovery, and restart ID across two separate instances", async () => {
    const fake = createFakeUpstashServer();
    const mkStore = () =>
      createUpstashStateStore(
        createUpstashKvClient({
          url: "https://fake.upstash.io",
          token: "secret-test-token",
          fetchImpl: fake.fetchImpl,
        }),
      );

    const storeA = mkStore();
    const storeB = mkStore();
    const inFlightA = new Map<string, Promise<AgentResponseDto>>();
    const inFlightB = new Map<string, Promise<AgentResponseDto>>();

    // Shared storeInstanceId stays identical across separate serverless instances.
    const idA = await storeA.ownership.getInstanceId();
    const idB = await storeB.ownership.getInstanceId();
    expect(idA).toBe(idB);

    let createCalls = 0;
    const seenKeys: string[] = [];
    const gateway: AgentGateway = {
      mode: "mock",
      async createResponse(_cmd, opts) {
        createCalls += 1;
        seenKeys.push(opts?.idempotencyKey ?? "");
        await new Promise((r) => setTimeout(r, 80));
        return makeDto();
      },
      async retrieveResponse() {
        return makeDto();
      },
      async answerResponse() {
        return makeDto();
      },
      async cancelResponse() {
        return makeDto({ status: "cancelled" });
      },
      async getConversationGenerationSummary() {
        return {
          mode: "mock",
          counts: { image: 0, video: 0, audio: 0, model3d: 0 },
          costsNanoUsd: { image: 0, video: 0, audio: 0, model3d: 0 },
          totalCount: 0,
          totalCostNanoUsd: 0,
          pricedRequestCount: 0,
          unpricedRequestCount: 0,
          models: [],
        };
      },
      getHealth() {
        return {
          mode: "mock",
          sdkVersion: "1.11.0-alpha.4",
          credentialsConfigured: false,
          liveVerified: false,
        };
      },
    };

    // Concurrent duplicate submission from Instance A and Instance B (NO shared inFlight map!)
    const [resA, resB] = await Promise.all([
      createOrRecoverResponse(
        {
          sessionId: "sess_1",
          command: { prompt: "Blue mug" },
          clientIdempotencyKey: "dup_shared_1",
          expectedStoreInstanceId: idA,
        },
        { gateway, store: storeA.ownership, ledger: storeA.idempotency, inFlight: inFlightA },
      ),
      createOrRecoverResponse(
        {
          sessionId: "sess_1",
          command: { prompt: "Blue mug" },
          clientIdempotencyKey: "dup_shared_1",
          expectedStoreInstanceId: idB,
        },
        {
          gateway,
          store: storeB.ownership,
          ledger: storeB.idempotency,
          inFlight: inFlightB,
          distributedWaitMs: 2_000,
          distributedPollMs: 25,
        },
      ),
    ]);

    expect(createCalls).toBe(1);
    expect(resA.replayed).toBe(false);
    expect(resB.replayed).toBe(true);
    expect(resA.response.id).toBe(resB.response.id);

    // Ownership registered by Instance A is immediately honored by Instance B, isolated from sess_2.
    const retrievedByB = await retrieveOwnedResponse(
      { sessionId: "sess_1", responseId: "resp_shared_1", expectedStoreInstanceId: idB },
      { gateway, store: storeB.ownership },
    );
    expect(retrievedByB.id).toBe("resp_shared_1");
    await expect(
      retrieveOwnedResponse(
        { sessionId: "sess_2", responseId: "resp_shared_1", expectedStoreInstanceId: idB },
        { gateway, store: storeB.ownership },
      ),
    ).rejects.toMatchObject({ httpStatus: 404 });

    // Reusing key with mismatched payload on Instance B throws 409 IDEMPOTENCY_CONFLICT.
    await expect(
      createOrRecoverResponse(
        {
          sessionId: "sess_1",
          command: { prompt: "Different prompt" },
          clientIdempotencyKey: "dup_shared_1",
          expectedStoreInstanceId: idB,
        },
        { gateway, store: storeB.ownership, ledger: storeB.idempotency, inFlight: inFlightB },
      ),
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT", httpStatus: 409 });

    // Lost acknowledgement on Instance A -> recovered on Instance B with exact same provider key!
    let lostAckAttempts = 0;
    const lostAckKeys: string[] = [];
    const flakyGateway: AgentGateway = {
      ...gateway,
      async createResponse(_cmd, opts) {
        lostAckAttempts += 1;
        lostAckKeys.push(opts?.idempotencyKey ?? "");
        if (lostAckAttempts === 1) {
          throw new AppAgentError({
            code: "TIMEOUT",
            httpStatus: 504,
            retryable: true,
            userMessage: "Timed out after server acceptance",
          });
        }
        return makeDto({ id: "resp_lost_1", conversationId: "conv_lost_1" });
      },
    };
    await expect(
      createOrRecoverResponse(
        {
          sessionId: "sess_1",
          command: { prompt: "Lost ack mug" },
          clientIdempotencyKey: "lost_k1",
          expectedStoreInstanceId: idA,
        },
        { gateway: flakyGateway, store: storeA.ownership, ledger: storeA.idempotency, inFlight: inFlightA },
      ),
    ).rejects.toMatchObject({ code: "TIMEOUT" });

    const recovered = await createOrRecoverResponse(
      {
        sessionId: "sess_1",
        command: { prompt: "Lost ack mug" },
        clientIdempotencyKey: "lost_k1",
        expectedStoreInstanceId: idB,
      },
      { gateway: flakyGateway, store: storeB.ownership, ledger: storeB.idempotency, inFlight: inFlightB },
    );
    expect(recovered.replayed).toBe(true);
    expect(recovered.response.id).toBe("resp_lost_1");
    expect(lostAckKeys).toHaveLength(2);
    expect(lostAckKeys[0]).toBe(lostAckKeys[1]);

    // Flush Redis -> new storeInstanceId -> stale client fails safely with 409 RECOVERY_UNAVAILABLE.
    fake.flushAll();
    const idAfterFlush = await storeB.ownership.getInstanceId();
    expect(idAfterFlush).not.toBe(idA);
    await expect(
      createOrRecoverResponse(
        {
          sessionId: "sess_1",
          command: { prompt: "After flush" },
          clientIdempotencyKey: "after_flush_1",
          expectedStoreInstanceId: idA,
        },
        { gateway, store: storeB.ownership, ledger: storeB.idempotency, inFlight: inFlightB },
      ),
    ).rejects.toMatchObject({ code: "RECOVERY_UNAVAILABLE", httpStatus: 409 });

    // Stale in_flight crash recovery: seed a 5s-old record left by a crashed Instance A.
    const staleKey = "gs:create:deadbeef:seed";
    const oldTs = Date.now() - 5_000;
    fake.forceRawSet(
      `unrendered:mock:idem:${staleKey}`,
      JSON.stringify({
        providerKey: staleKey,
        payloadHash: "hash_stale_1",
        status: "in_flight",
        createdAt: oldTs,
        updatedAt: oldTs,
      }),
    );
    expect(await storeB.idempotency.claimStaleInFlight(staleKey, 10_000)).toBe(false);
    expect(await storeB.idempotency.claimStaleInFlight(staleKey, 1_000)).toBe(true);
    // Immediate second claim by Instance A fails because updatedAt was refreshed atomically.
    expect(await storeA.idempotency.claimStaleInFlight(staleKey, 1_000)).toBe(false);
  });

  it("isolates mock and live storage namespaces completely", async () => {
    const fake = createFakeUpstashServer();
    const kv = createUpstashKvClient({
      url: "https://fake.upstash.io",
      token: "secret-test-token",
      fetchImpl: fake.fetchImpl,
    });
    const mockStore = createUpstashStateStore(kv, { namespace: "mock" });
    const liveStore = createUpstashStateStore(kv, { namespace: "live" });

    expect(mockStore.mockKv).not.toBeNull();
    expect(liveStore.mockKv).toBeNull();

    const mockInstanceId = await mockStore.ownership.getInstanceId();
    const liveInstanceId = await liveStore.ownership.getInstanceId();
    expect(mockInstanceId).not.toBe(liveInstanceId);

    await mockStore.ownership.registerResponse("sess_1", "mock_resp_1", "mock_conv_1");
    await mockStore.ownership.registerArtifacts("sess_1", ["mock_art_1"]);
    expect(await liveStore.ownership.ownsResponse("sess_1", "mock_resp_1")).toBe(false);
    expect(await liveStore.ownership.ownsConversation("sess_1", "mock_conv_1")).toBe(false);
    expect(await liveStore.ownership.ownsArtifact("sess_1", "mock_art_1")).toBe(false);

    // Same idempotency key in mock does not collide with live.
    const mockIdem = await mockStore.idempotency.begin("gs:create:s1:k1", "hash_mock");
    const liveIdem = await liveStore.idempotency.begin("gs:create:s1:k1", "hash_live");
    expect(mockIdem.outcome).toBe("new");
    expect(liveIdem.outcome).toBe("new");

    // Mock generation usage does not consume live generation quota.
    const rlEnv = {
      RATE_LIMIT_GENERATIONS_PER_HOUR: "1",
      RATE_LIMIT_GLOBAL_GENERATIONS_PER_HOUR: "1",
    };
    await checkNewGenerationLimitAsync("sess_1", mockStore.rateLimits, rlEnv);
    await expect(
      checkNewGenerationLimitAsync("sess_1", liveStore.rateLimits, rlEnv),
    ).resolves.toBeUndefined();

    // Login rate limiting stays shared across modes.
    const req = new NextRequest("https://example.vercel.app/api/auth/login", {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.9" },
    });
    for (let i = 0; i < 5; i += 1) {
      await recordLoginFailureAsync(req, mockStore.rateLimits);
    }
    await expect(
      checkLoginAttemptLimitAsync(req, liveStore.rateLimits),
    ).rejects.toMatchObject({ code: "RATE_LIMITED", httpStatus: 429 });
  });

  it("enforces consistent rate limits and shares mock gateway state across separate instances", async () => {
    const fake = createFakeUpstashServer();
    const mkStore = () =>
      createUpstashStateStore(
        createUpstashKvClient({
          url: "https://fake.upstash.io",
          token: "secret-test-token",
          fetchImpl: fake.fetchImpl,
        }),
      );
    const storeA = mkStore();
    const storeB = mkStore();

    // Distributed generation counter: A uses 1, B uses 1, A gets 429 on 3rd (limit 2/hr).
    const env = {
      RATE_LIMIT_GENERATIONS_PER_HOUR: "2",
      RATE_LIMIT_GLOBAL_GENERATIONS_PER_HOUR: "5",
    };
    await checkNewGenerationLimitAsync("sess_shared", storeA.rateLimits, env);
    await checkNewGenerationLimitAsync("sess_shared", storeB.rateLimits, env);
    await expect(
      checkNewGenerationLimitAsync("sess_shared", storeA.rateLimits, env),
    ).rejects.toMatchObject({ code: "RATE_LIMITED", httpStatus: 429 });

    // Distributed login failure counter across instances.
    const req = new NextRequest("https://example.vercel.app/api/auth/login", {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.4" },
    });
    for (let i = 0; i < 5; i += 1) {
      await recordLoginFailureAsync(
        req,
        i % 2 === 0 ? storeA.rateLimits : storeB.rateLimits,
      );
    }
    await expect(
      checkLoginAttemptLimitAsync(req, storeB.rateLimits),
    ).rejects.toMatchObject({ code: "RATE_LIMITED", httpStatus: 429 });

    // Shared mock gateway state across Instance A -> Instance B.
    const mockA = createMockAgentGateway({ kv: storeA.mockKv });
    const mockB = createMockAgentGateway({ kv: storeB.mockKv });
    const created = await mockA.createResponse({ prompt: "Shared lamp" });
    const polled1 = await mockB.retrieveResponse(created.id);
    const polled2 = await mockB.retrieveResponse(created.id);
    expect(polled1.id).toBe(created.id);
    expect(polled2.status).toBe("completed");
    expect(polled2.artifacts).toHaveLength(1);
  });

  it("fails closed with 503 STORAGE_UNAVAILABLE and redacts tokens when Redis is unavailable", async () => {
    const fake = createFakeUpstashServer();
    const token = "super-secret-upstash-token-xyz";
    const store = createUpstashStateStore(
      createUpstashKvClient({
        url: "https://fake.upstash.io",
        token,
        fetchImpl: fake.fetchImpl,
      }),
    );

    fake.failNextWith({ throwNetwork: true });
    await expect(store.ownership.getInstanceId()).rejects.toMatchObject({
      code: "STORAGE_UNAVAILABLE",
      httpStatus: 503,
      retryable: true,
    });

    fake.failNextWith({ status: 500 });
    await expect(store.ownership.ownsResponse("s1", "r1")).rejects.toMatchObject({
      code: "STORAGE_UNAVAILABLE",
      httpStatus: 503,
    });

    fake.failNextWith({ redisError: `ERR auth failed ${token}` });
    try {
      await store.ownership.ownsResponse("s1", "r1");
      expect.unreachable("Should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(AppAgentError);
      expect((error as AppAgentError).userMessage).not.toContain(token);
      expect((error as AppAgentError).httpStatus).toBe(503);
    }
  });
});
