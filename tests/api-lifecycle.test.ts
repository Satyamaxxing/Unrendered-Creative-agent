import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postSession } from "@/app/api/session/route";
import { POST as postResponses } from "@/app/api/responses/route";
import { GET as getResponse } from "@/app/api/responses/[id]/route";
import { POST as postAnswer } from "@/app/api/responses/[id]/answer/route";
import {
  createOrRecoverResponse,
  resetInFlightMapForTests,
  submitOwnedAnswer,
} from "@/lib/agent/lifecycle";
import { createMockAgentGateway } from "@/lib/agent/mock-gateway";
import { SESSION_COOKIE_NAME, SessionOwnershipStore } from "@/lib/security/session";
import { IdempotencyLedger } from "@/lib/security/idempotency";
import type { AgentGateway } from "@/lib/agent/types";
import type { AgentResponseDto } from "@/lib/agent/dto";

const BASE_URL = "http://localhost:3000";

function extractCookieValue(response: Response): string {
  const raw = response.headers.get("set-cookie") ?? "";
  const match = raw.match(new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`));
  if (!match?.[1]) {
    throw new Error(`Expected ${SESSION_COOKIE_NAME} cookie in "${raw}"`);
  }
  return match[1];
}

function makeRequest(
  path: string,
  options: {
    method?: string;
    cookie?: string;
    headers?: Record<string, string>;
    body?: unknown;
    rawBody?: string;
    urlBase?: string;
  } = {},
): NextRequest {
  const url = `${options.urlBase ?? BASE_URL}${path}`;
  const headers = new Headers(options.headers);
  if (options.cookie) {
    headers.set("cookie", `${SESSION_COOKIE_NAME}=${options.cookie}`);
  }
  let body: BodyInit | undefined;
  if (options.rawBody !== undefined) {
    if (!headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
    body = options.rawBody;
  } else if (options.body !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(options.body);
  }
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    ...(body !== undefined ? { body } : {}),
  });
}

async function initSession(urlBase = BASE_URL) {
  const res = await postSession(
    makeRequest("/api/session", { method: "POST", urlBase }),
  );
  const data = (await res.json()) as {
    session: { initialized: boolean; recovered: boolean; storeInstanceId: string };
    mode: string;
    sdkVersion: string;
    credentialsConfigured: boolean;
    liveVerified: boolean;
  };
  return { res, data, cookie: extractCookieValue(res) };
}

describe("Phase 2 HTTP API lifecycle (mock mode, zero network calls)", () => {
  const originalEnv = { ...process.env };
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    process.env.FAL_AGENT_MODE = "mock";
    delete process.env.FAL_KEY;
    delete process.env.FAL_KEY_ID;
    delete process.env.FAL_KEY_SECRET;
    process.env.SESSION_SECRET = "test-session-secret-with-at-least-32-chars";
    resetInFlightMapForTests();
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    resetInFlightMapForTests();
    vi.restoreAllMocks();
  });

  it("initializes and recovers a session with safe HTTP/HTTPS cookie flags", async () => {
    const httpSession = await initSession("http://localhost:3000");
    expect(httpSession.res.status).toBe(201);
    expect(httpSession.res.headers.get("cache-control")).toBe("no-store");
    expect(httpSession.data).toMatchObject({
      session: { initialized: true, recovered: false },
      mode: "mock",
      sdkVersion: "1.11.0-alpha.4",
      credentialsConfigured: false,
      liveVerified: false,
    });
    const httpSetCookie = httpSession.res.headers.get("set-cookie") ?? "";
    expect(httpSetCookie.toLowerCase()).toContain("httponly");
    expect(httpSetCookie.toLowerCase()).toContain("samesite=lax");
    expect(httpSetCookie.toLowerCase()).not.toContain("secure");

    const recovered = await postSession(
      makeRequest("/api/session", {
        method: "POST",
        cookie: httpSession.cookie,
      }),
    );
    expect(recovered.status).toBe(200);
    expect((await recovered.json()).session.recovered).toBe(true);

    const httpsSession = await postSession(
      makeRequest("/api/session", {
        method: "POST",
        urlBase: "https://example.com",
        headers: { "x-forwarded-proto": "https" },
      }),
    );
    expect((httpsSession.headers.get("set-cookie") ?? "").toLowerCase()).toContain(
      "secure",
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("completes prompt-to-artifact lifecycle and multi-turn refinement referencing an owned artifact", async () => {
    const { cookie, data: sess } = await initSession();
    const hdr = { "x-store-instance-id": sess.session.storeInstanceId };

    const createRes = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        headers: hdr,
        body: {
          prompt: "Minimalist ceramic mug on warm oak",
          idempotencyKey: "lifecycle-1",
        },
      }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      response: AgentResponseDto;
      replayed: boolean;
    };
    expect(created.replayed).toBe(false);
    expect(created.response.mode).toBe("mock");
    expect(created.response.status).toBe("queued");

    const poll1 = await getResponse(
      makeRequest(`/api/responses/${created.response.id}`, { cookie, headers: hdr }),
      { params: Promise.resolve({ id: created.response.id }) },
    );
    expect(poll1.status).toBe(200);
    expect((await poll1.json()).response.phase).toBe("running");

    const poll2 = await getResponse(
      makeRequest(`/api/responses/${created.response.id}`, { cookie, headers: hdr }),
      { params: Promise.resolve({ id: created.response.id }) },
    );
    const done = (await poll2.json()) as { response: AgentResponseDto };
    expect(done.response.status).toBe("completed");
    expect(done.response.artifacts).toHaveLength(1);
    const firstArtifactId = done.response.artifacts[0]!.id;
    expect(done.response.artifacts[0]?.isSimulated).toBe(true);

    // Follow-up refinement referencing the owned artifact in the same conversation
    const refineRes = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        headers: hdr,
        body: {
          prompt: "Make the morning lighting warmer",
          conversationId: done.response.conversationId,
          artifactRef: { artifactId: firstArtifactId, revision: 1 },
          idempotencyKey: "lifecycle-refine-1",
        },
      }),
    );
    expect(refineRes.status).toBe(201);
    const refined = (await refineRes.json()) as { response: AgentResponseDto };
    expect(refined.response.conversationId).toBe(done.response.conversationId);
    expect(refined.response.id).not.toBe(created.response.id);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("enforces cross-session isolation for responses, conversations, and referenced artifacts", async () => {
    const s1 = await initSession();
    const s2 = await initSession();

    const c1 = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie: s1.cookie,
        body: { prompt: "Skincare bottle", idempotencyKey: "own-1" },
      }),
    );
    const created = (await c1.json()) as { response: AgentResponseDto };
    await getResponse(
      makeRequest(`/api/responses/${created.response.id}`, { cookie: s1.cookie }),
      { params: Promise.resolve({ id: created.response.id }) },
    );
    const doneRes = await getResponse(
      makeRequest(`/api/responses/${created.response.id}`, { cookie: s1.cookie }),
      { params: Promise.resolve({ id: created.response.id }) },
    );
    const done = (await doneRes.json()) as { response: AgentResponseDto };
    const artId = done.response.artifacts[0]!.id;

    // Session 2 cannot read session 1's response
    const crossRead = await getResponse(
      makeRequest(`/api/responses/${created.response.id}`, { cookie: s2.cookie }),
      { params: Promise.resolve({ id: created.response.id }) },
    );
    expect(crossRead.status).toBe(404);

    // Session 2 cannot answer session 1's response
    const crossAns = await postAnswer(
      makeRequest(`/api/responses/${created.response.id}/answer`, {
        method: "POST",
        cookie: s2.cookie,
        body: {
          inputRequestId: "inp_fake",
          idempotencyKey: "x-ans-1",
          answer: { kind: "approval", decision: "approve" },
        },
      }),
      { params: Promise.resolve({ id: created.response.id }) },
    );
    expect(crossAns.status).toBe(404);

    // Session 2 cannot continue session 1's conversation
    const crossConv = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie: s2.cookie,
        body: {
          prompt: "Hijack conv",
          conversationId: done.response.conversationId,
          idempotencyKey: "x-conv-1",
        },
      }),
    );
    expect(crossConv.status).toBe(404);

    // Session 2 cannot reference session 1's artifact
    const crossArt = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie: s2.cookie,
        body: {
          prompt: "Hijack artifact",
          artifactRef: { artifactId: artId, revision: 1 },
          idempotencyKey: "x-art-1",
        },
      }),
    );
    expect(crossArt.status).toBe(404);
  });

  it("handles valid clarification/approval, invalid answers, stale requests, and pending_submission recovery", async () => {
    const { cookie } = await initSession();

    // Clarification flow
    const clarRes = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        body: {
          prompt: "Coffee bag hero shot",
          mockScenario: "clarify",
          idempotencyKey: "clar-1",
        },
      }),
    );
    const clarId = ((await clarRes.json()) as { response: AgentResponseDto }).response.id;
    const clarWait = (
      (await (
        await getResponse(
          makeRequest(`/api/responses/${clarId}`, { cookie }),
          { params: Promise.resolve({ id: clarId }) },
        )
      ).json()) as { response: AgentResponseDto }
    ).response;
    const clarInputId = clarWait.pendingInputs[0]!.id;

    // Invalid option rejected (400) and releases reservation so user can fix input
    const badOpt = await postAnswer(
      makeRequest(`/api/responses/${clarId}/answer`, {
        method: "POST",
        cookie,
        body: {
          inputRequestId: clarInputId,
          idempotencyKey: "clar-bad-opt",
          answer: {
            kind: "answers",
            answers: [
              { questionId: "q_surface", selectedOptionIds: ["not_real"] },
              { questionId: "q_mood", selectedOptionIds: ["opt_soft"] },
            ],
          },
        },
      }),
      { params: Promise.resolve({ id: clarId }) },
    );
    expect(badOpt.status).toBe(400);

    // Free text rejected when allowText is false
    const badText = await postAnswer(
      makeRequest(`/api/responses/${clarId}/answer`, {
        method: "POST",
        cookie,
        body: {
          inputRequestId: clarInputId,
          idempotencyKey: "clar-bad-text",
          answer: {
            kind: "answers",
            answers: [
              { questionId: "q_surface", selectedOptionIds: ["opt_marble"] },
              { questionId: "q_mood", selectedOptionIds: ["opt_soft"], text: "disallowed" },
            ],
          },
        },
      }),
      { params: Promise.resolve({ id: clarId }) },
    );
    expect(badText.status).toBe(400);

    // Valid answer succeeds and replays safely with identical key
    const validAnsBody = {
      inputRequestId: clarInputId,
      idempotencyKey: "clar-ans-ok",
      answer: {
        kind: "answers",
        answers: [
          { questionId: "q_surface", selectedOptionIds: ["opt_marble"] },
          { questionId: "q_mood", selectedOptionIds: ["opt_soft", "opt_dramatic"] },
        ],
      },
    };
    const ansOk = await postAnswer(
      makeRequest(`/api/responses/${clarId}/answer`, {
        method: "POST",
        cookie,
        body: validAnsBody,
      }),
      { params: Promise.resolve({ id: clarId }) },
    );
    expect(ansOk.status).toBe(200);

    const ansReplay = await postAnswer(
      makeRequest(`/api/responses/${clarId}/answer`, {
        method: "POST",
        cookie,
        body: validAnsBody,
      }),
      { params: Promise.resolve({ id: clarId }) },
    );
    expect(ansReplay.status).toBe(200);
    expect((await ansReplay.json()).replayed).toBe(true);

    // Stale answer with a new key is rejected (409)
    const staleAns = await postAnswer(
      makeRequest(`/api/responses/${clarId}/answer`, {
        method: "POST",
        cookie,
        body: {
          ...validAnsBody,
          idempotencyKey: "clar-ans-stale",
        },
      }),
      { params: Promise.resolve({ id: clarId }) },
    );
    expect(staleAns.status).toBe(409);

    // Pending submission recovery with original key resumes cleanly
    const psRes = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        body: {
          prompt: "Watch shot",
          mockScenario: "pending_submission",
          idempotencyKey: "ps-create",
        },
      }),
    );
    const psId = ((await psRes.json()) as { response: AgentResponseDto }).response.id;
    const psWait = (
      (await (
        await getResponse(makeRequest(`/api/responses/${psId}`, { cookie }), {
          params: Promise.resolve({ id: psId }),
        })
      ).json()) as { response: AgentResponseDto }
    ).response;
    const psInputId = psWait.pendingInputs[0]!.id;
    const psAnsBody = {
      inputRequestId: psInputId,
      idempotencyKey: "ps-ans-1",
      answer: { kind: "approval", decision: "approve" },
    };

    const psFirst = await postAnswer(
      makeRequest(`/api/responses/${psId}/answer`, {
        method: "POST",
        cookie,
        body: psAnsBody,
      }),
      { params: Promise.resolve({ id: psId }) },
    );
    expect((await psFirst.json()).response.pendingSubmission?.action).toBe("retry_input");

    // Different key is blocked while pending_submission awaits original key retry
    const psWrongKey = await postAnswer(
      makeRequest(`/api/responses/${psId}/answer`, {
        method: "POST",
        cookie,
        body: { ...psAnsBody, idempotencyKey: "ps-ans-other" },
      }),
      { params: Promise.resolve({ id: psId }) },
    );
    expect(psWrongKey.status).toBe(409);

    // Same key retries and resumes
    const psRetry = await postAnswer(
      makeRequest(`/api/responses/${psId}/answer`, {
        method: "POST",
        cookie,
        body: psAnsBody,
      }),
      { params: Promise.resolve({ id: psId }) },
    );
    const psRetryData = (await psRetry.json()) as {
      response: AgentResponseDto;
      replayed: boolean;
    };
    expect(psRetryData.replayed).toBe(true);
    expect(psRetryData.response.pendingSubmission).toBeNull();

    // Standard approval reject flow (never auto-approved)
    const appRes = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        body: {
          prompt: "Minimalist poster",
          mockScenario: "approve",
          idempotencyKey: "app-create",
        },
      }),
    );
    const appId = ((await appRes.json()) as { response: AgentResponseDto }).response.id;
    const appWait = (
      (await (
        await getResponse(makeRequest(`/api/responses/${appId}`, { cookie }), {
          params: Promise.resolve({ id: appId }),
        })
      ).json()) as { response: AgentResponseDto }
    ).response;
    expect(appWait.pendingInputs[0]?.kind).toBe("approval");
    const appReject = await postAnswer(
      makeRequest(`/api/responses/${appId}/answer`, {
        method: "POST",
        cookie,
        body: {
          inputRequestId: appWait.pendingInputs[0]!.id,
          idempotencyKey: "app-reject-1",
          answer: { kind: "approval", decision: "reject" },
        },
      }),
      { params: Promise.resolve({ id: appId }) },
    );
    expect(appReject.status).toBe(200);
    const appDone = (
      (await (
        await getResponse(makeRequest(`/api/responses/${appId}`, { cookie }), {
          params: Promise.resolve({ id: appId }),
        })
      ).json()) as { response: AgentResponseDto }
    ).response;
    expect(appDone.status).toBe("completed");
    expect(appDone.artifacts).toHaveLength(0);
  });

  it("handles lost acknowledgement recovery, payload mismatch (409), partial failure, and credit errors", async () => {
    const { cookie, data: sess } = await initSession();

    // Lost ACK then same-key recovery
    const lostBody = {
      prompt: "Amber perfume bottle",
      mockScenario: "lost_ack",
      idempotencyKey: "lost-ack-1",
    };
    const firstAttempt = await postResponses(
      makeRequest("/api/responses", { method: "POST", cookie, body: lostBody }),
    );
    expect(firstAttempt.status).toBe(504);
    expect((await firstAttempt.json()).error.code).toBe("TIMEOUT");

    const retryAttempt = await postResponses(
      makeRequest("/api/responses", { method: "POST", cookie, body: lostBody }),
    );
    expect(retryAttempt.status).toBe(200);
    const recovered = (await retryAttempt.json()) as {
      response: AgentResponseDto;
      replayed: boolean;
    };
    expect(recovered.replayed).toBe(true);
    expect(recovered.response.id).toBeTruthy();

    // Payload mismatch with same key -> 409 IDEMPOTENCY_CONFLICT
    const mismatch = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        body: { ...lostBody, prompt: "Completely different prompt" },
      }),
    );
    expect(mismatch.status).toBe(409);
    expect((await mismatch.json()).error.code).toBe("IDEMPOTENCY_CONFLICT");

    // Partial failure retains usable artifact without claiming full success
    const pf = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        body: {
          prompt: "Sneaker angles",
          mockScenario: "partial_failure",
          idempotencyKey: "pf-1",
        },
      }),
    );
    const pfId = ((await pf.json()) as { response: AgentResponseDto }).response.id;
    await getResponse(makeRequest(`/api/responses/${pfId}`, { cookie }), {
      params: Promise.resolve({ id: pfId }),
    });
    const pfFinal = (
      (await (
        await getResponse(makeRequest(`/api/responses/${pfId}`, { cookie }), {
          params: Promise.resolve({ id: pfId }),
        })
      ).json()) as { response: AgentResponseDto }
    ).response;
    expect(pfFinal.status).toBe("failed");
    expect(pfFinal.artifacts).toHaveLength(1);
    expect(pfFinal.error?.code).toBe("partial_failure");

    // Insufficient credits
    const cred = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        body: {
          prompt: "Luxury watch",
          mockScenario: "insufficient_credits",
          idempotencyKey: "cred-1",
        },
      }),
    );
    expect(cred.status).toBe(402);
    expect((await cred.json()).error.code).toBe("INSUFFICIENT_CREDITS");

    // Stale storeInstanceId simulates server restart recovery failure
    const staleStore = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        headers: { "x-store-instance-id": "old-restarted-instance" },
        body: { prompt: "Restart test", idempotencyKey: "restart-1" },
      }),
    );
    expect(staleStore.status).toBe(409);
    expect((await staleStore.json()).error.code).toBe("RECOVERY_UNAVAILABLE");
    expect(sess.session.storeInstanceId).not.toBe("old-restarted-instance");
  });

  it("prevents duplicate provider calls on concurrent submissions with identical keys", async () => {
    const inner = createMockAgentGateway();
    let providerCalls = 0;
    const delayedGateway: AgentGateway = {
      ...inner,
      async createResponse(command, options) {
        providerCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 40));
        return inner.createResponse(command, options);
      },
    };
    const store = new SessionOwnershipStore();
    const ledger = new IdempotencyLedger();

    const [r1, r2, r3] = await Promise.all([
      createOrRecoverResponse(
        {
          sessionId: "sess_concurrent",
          command: { prompt: "Glass tumbler studio shot" },
          clientIdempotencyKey: "dup-key-1",
        },
        { gateway: delayedGateway, store, ledger },
      ),
      createOrRecoverResponse(
        {
          sessionId: "sess_concurrent",
          command: { prompt: "Glass tumbler studio shot" },
          clientIdempotencyKey: "dup-key-1",
        },
        { gateway: delayedGateway, store, ledger },
      ),
      createOrRecoverResponse(
        {
          sessionId: "sess_concurrent",
          command: { prompt: "Glass tumbler studio shot" },
          clientIdempotencyKey: "dup-key-1",
        },
        { gateway: delayedGateway, store, ledger },
      ),
    ]);

    expect(providerCalls).toBe(1);
    expect(r1.response.id).toBe(r2.response.id);
    expect(r2.response.id).toBe(r3.response.id);
    expect([r1.replayed, r2.replayed, r3.replayed].filter((v) => !v)).toHaveLength(1);
  });

  it("rejects cross-origin mutations, malformed/oversized JSON, missing sessions, mockScenario in live mode, and missing live credentials", async () => {
    const { cookie } = await initSession();

    // Missing session cookie
    const noSess = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        body: { prompt: "Test", idempotencyKey: "ns-1" },
      }),
    );
    expect(noSess.status).toBe(401);

    // Cross-origin mutation rejected
    const crossOrigin = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        headers: { origin: "https://evil.example" },
        body: { prompt: "CSRF", idempotencyKey: "csrf-1" },
      }),
    );
    expect(crossOrigin.status).toBe(403);

    const crossSiteFetch = await postSession(
      makeRequest("/api/session", {
        method: "POST",
        headers: { "sec-fetch-site": "cross-site" },
      }),
    );
    expect(crossSiteFetch.status).toBe(403);

    // Malformed JSON rejected
    const badJson = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        rawBody: "{not valid json",
      }),
    );
    expect(badJson.status).toBe(400);

    // Oversized body rejected (413)
    const huge = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        rawBody: JSON.stringify({ prompt: "a".repeat(40_000), idempotencyKey: "big-1" }),
      }),
    );
    expect(huge.status).toBe(413);

    // Live mode without credentials fails closed (503) and blocks mockScenario
    process.env.FAL_AGENT_MODE = "live";
    delete process.env.FAL_KEY;
    const liveNoCreds = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        body: { prompt: "Real shot", idempotencyKey: "live-1" },
      }),
    );
    expect(liveNoCreds.status).toBe(503);
    expect((await liveNoCreds.json()).error.code).toBe("MISSING_CREDENTIALS");

    process.env.FAL_KEY = "fake-unit-test-key:not-used";
    const liveMockScenario = await postResponses(
      makeRequest("/api/responses", {
        method: "POST",
        cookie,
        body: {
          prompt: "Real shot",
          mockScenario: "happy",
          idempotencyKey: "live-mock-1",
        },
      }),
    );
    expect(liveMockScenario.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("blocks unverified or disallowed live models at approval gate while allowing declines", async () => {
    const makeLiveApprovalDto = (
      op: { id: string; name: string } | null,
    ): AgentResponseDto => ({
      id: "resp_gate",
      mode: "live",
      status: "in_progress",
      conversationId: "conv_gate",
      phase: "waiting_for_input",
      sequenceNumber: 1,
      isTerminal: false,
      isStopped: true,
      outputText: "",
      output: op
        ? [
            {
              type: "fal.operation",
              item: {
                id: op.id,
                kind: "generation",
                name: op.name,
                status: "queued",
                artifactIds: [],
                error: null,
                progress: null,
              },
            },
          ]
        : [],
      artifacts: [],
      finalArtifacts: [],
      pendingInputs: [
        {
          id: "inp_gate",
          kind: "approval",
          status: "pending",
          prompt: "Approve generation?",
          expiresAt: null,
          target: { itemId: "op_expected", revision: 1 },
          acceptedAnswers: ["approve", "reject"],
        },
      ],
      pendingSubmission: null,
      activities: [],
      activatedSkills: [],
      error: null,
      modelUsage: null,
      usageCost: null,
    });

    const runCase = async (
      op: { id: string; name: string } | null,
      decision: "approve" | "reject",
    ) => {
      const answerSpy = vi.fn().mockResolvedValue(
        makeLiveApprovalDto({ id: "op_expected", name: "fal-ai/flux/schnell" }),
      );
      const fakeGateway: AgentGateway = {
        mode: "live",
        createResponse: vi.fn(),
        retrieveResponse: vi.fn().mockResolvedValue(makeLiveApprovalDto(op)),
        answerResponse: answerSpy,
        cancelResponse: vi.fn(),
        getConversationGenerationSummary: vi.fn(),
        getHealth: () => ({
          mode: "live",
          sdkVersion: "1.11.0-alpha.4",
          credentialsConfigured: true,
          liveVerified: true,
        }),
      };
      const store = new SessionOwnershipStore();
      store.registerResponse("s_gate", "resp_gate", "conv_gate");
      const ledger = new IdempotencyLedger();

      const promise = submitOwnedAnswer(
        {
          sessionId: "s_gate",
          responseId: "resp_gate",
          command: {
            inputRequestId: "inp_gate",
            answer: { kind: "approval", decision },
          },
          clientIdempotencyKey: `gate-${decision}`,
        },
        { gateway: fakeGateway, store, ledger },
      );
      return { promise, answerSpy, ledger };
    };

    // Missing operation -> 409 APPROVAL_MODEL_UNVERIFIED
    const missingOp = await runCase(null, "approve");
    await expect(missingOp.promise).rejects.toMatchObject({
      code: "APPROVAL_MODEL_UNVERIFIED",
      httpStatus: 409,
    });
    expect(missingOp.answerSpy).not.toHaveBeenCalled();
    expect(missingOp.ledger.size).toBe(0);

    // Non-permitted model -> 403 MODEL_NOT_PERMITTED
    const badModel = await runCase(
      { id: "op_expected", name: "fal-ai/kling-video/v2" },
      "approve",
    );
    await expect(badModel.promise).rejects.toMatchObject({
      code: "MODEL_NOT_PERMITTED",
      httpStatus: 403,
    });
    expect(badModel.answerSpy).not.toHaveBeenCalled();
    expect(badModel.ledger.size).toBe(0);

    // Permitted model -> approve succeeds
    const goodModel = await runCase(
      { id: "op_expected", name: "fal-ai/flux/schnell" },
      "approve",
    );
    await expect(goodModel.promise).resolves.toBeTruthy();
    expect(goodModel.answerSpy).toHaveBeenCalledTimes(1);

    // Decline is NEVER blocked even if operation/model is unpermitted
    const declineUnpermitted = await runCase(
      { id: "op_expected", name: "fal-ai/kling-video/v2" },
      "reject",
    );
    await expect(declineUnpermitted.promise).resolves.toBeTruthy();
    expect(declineUnpermitted.answerSpy).toHaveBeenCalledTimes(1);
  });
});
