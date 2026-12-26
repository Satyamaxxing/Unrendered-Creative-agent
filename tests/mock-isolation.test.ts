import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentClient } from "@fal-ai/client";
import { createFalAgentGateway } from "@/lib/agent/fal-gateway";
import {
  createMockAgentGateway,
  buildMockResponseView,
} from "@/lib/agent/mock-gateway";
import {
  getAgentGateway,
  resetMockGatewayForTests,
} from "@/lib/agent/provider";
import { AppAgentError } from "@/lib/agent/errors";

describe("Mock provider isolation from real fal SDK", () => {
  afterEach(() => {
    resetMockGatewayForTests();
    vi.restoreAllMocks();
  });

  it("defaults to mock mode without credentials or network access", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const gateway = getAgentGateway({});

    expect(gateway.mode).toBe("mock");
    expect(gateway.getHealth()).toEqual({
      mode: "mock",
      sdkVersion: "1.11.0-alpha.4",
      credentialsConfigured: false,
      liveVerified: false,
    });

    const created = await gateway.createResponse(
      { prompt: "Blue ceramic mug on warm oak" },
      { idempotencyKey: "k-1" },
    );
    expect(created.mode).toBe("mock");
    expect(created.status).toBe("queued");

    const running = await gateway.retrieveResponse(created.id);
    expect(running.phase).toBe("running");

    const done = await gateway.retrieveResponse(created.id);
    expect(done.status).toBe("completed");
    expect(done.artifacts).toHaveLength(1);
    expect(done.artifacts[0]?.isSimulated).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("exercises clarification, approval reject, partial failure, and pending_submission in mock mode", async () => {
    const mock = createMockAgentGateway();

    // Clarification flow
    const c = await mock.createResponse({ prompt: "Studio shot", mockScenario: "clarify" });
    const cWait = await mock.retrieveResponse(c.id);
    expect(cWait.phase).toBe("waiting_for_input");
    expect(cWait.pendingInputs[0]?.kind).toBe("clarification");
    await mock.answerResponse(c.id, {
      inputRequestId: cWait.pendingInputs[0]!.id,
      answer: {
        kind: "answers",
        answers: [
          { question_id: "q_surface", selected_option_ids: ["opt_marble"] },
          { question_id: "q_mood", selected_option_ids: ["opt_soft"] },
        ],
      },
    });
    const cDone = await mock.retrieveResponse(c.id);
    expect(cDone.status).toBe("completed");

    // Approval reject flow
    const a = await mock.createResponse({ prompt: "Poster", mockScenario: "approve" });
    const aWait = await mock.retrieveResponse(a.id);
    await mock.answerResponse(a.id, {
      inputRequestId: aWait.pendingInputs[0]!.id,
      answer: { kind: "approval", decision: "reject" },
    });
    const aDone = await mock.retrieveResponse(a.id);
    expect(aDone.status).toBe("completed");
    expect(aDone.artifacts).toHaveLength(0);

    // Partial failure retains usable artifact
    const p = await mock.createResponse({ prompt: "Bottle", mockScenario: "partial_failure" });
    await mock.retrieveResponse(p.id);
    const pDone = await mock.retrieveResponse(p.id);
    expect(pDone.status).toBe("failed");
    expect(pDone.artifacts).toHaveLength(1);
    expect(pDone.error?.code).toBe("partial_failure");

    // Pending submission recovery
    const s = await mock.createResponse({ prompt: "Watch", mockScenario: "pending_submission" });
    const sWait = await mock.retrieveResponse(s.id);
    const firstAns = await mock.answerResponse(
      s.id,
      {
        inputRequestId: sWait.pendingInputs[0]!.id,
        answer: { kind: "approval", decision: "approve" },
      },
      { idempotencyKey: "ans-key-1" },
    );
    expect(firstAns.pendingSubmission?.action).toBe("retry_input");
    const retryAns = await mock.answerResponse(
      s.id,
      {
        inputRequestId: sWait.pendingInputs[0]!.id,
        answer: { kind: "approval", decision: "approve" },
      },
      { idempotencyKey: "ans-key-1" },
    );
    expect(retryAns.pendingSubmission).toBeNull();
    const sDone = await mock.retrieveResponse(s.id);
    expect(sDone.status).toBe("completed");
  });

  it("simulates lost acknowledgement without creating duplicate mock records on same-key retry", async () => {
    const mock = createMockAgentGateway();
    await expect(
      mock.createResponse(
        { prompt: "Skincare bottle", mockScenario: "lost_ack" },
        { idempotencyKey: "lost-1" },
      ),
    ).rejects.toMatchObject({ code: "TIMEOUT" });

    const recovered = await mock.createResponse(
      { prompt: "Skincare bottle", mockScenario: "lost_ack" },
      { idempotencyKey: "lost-1" },
    );
    expect(recovered.id).toBe("mock_resp_1");
  });

  it("routes live gateway calls to injected AgentClient and rejects mockScenario", async () => {
    const fakeView = buildMockResponseView({
      id: "live_resp_1",
      status: "queued",
      output: [],
      error: null,
      usage: null,
      fal: {
        conversation_id: "live_conv_1",
        phase: "queued",
        sequence_number: 0,
        pending_input_ids: [],
        final_artifact_ids: [],
      },
    });
    const createSpy = vi.fn().mockResolvedValue(fakeView);
    const fakeClient = {
      responses: {
        create: createSpy,
        retrieve: vi.fn().mockResolvedValue(fakeView),
        answer: vi.fn().mockResolvedValue(fakeView),
        cancel: vi.fn().mockResolvedValue(fakeView),
      },
      conversations: {
        generationSummary: vi.fn(),
      },
    } as unknown as AgentClient;

    const gateway = createFalAgentGateway({
      client: fakeClient,
      config: {
        mode: "live",
        timeoutMs: 15_000,
        credentials: "id:secret",
        credentialsConfigured: true,
        preferredImageModel: "fal-ai/flux/schnell",
        enforceReviewBeforeGenerating: true,
      },
    });

    await expect(
      gateway.createResponse({ prompt: "Mug", mockScenario: "happy" }),
    ).rejects.toBeInstanceOf(AppAgentError);
    expect(createSpy).not.toHaveBeenCalled();

    const dto = await gateway.createResponse(
      {
        prompt: "Make lighting warmer",
        conversationId: "live_conv_1",
        artifactRef: { artifactId: "art_9", revision: 1 },
        onAmbiguity: "ask",
        // Even if a caller attempts to disable review, live mode enforces true server-side.
        reviewBeforeGenerating: false,
      },
      { idempotencyKey: "gs:create:abc:def" },
    );
    expect(dto.mode).toBe("live");
    expect(dto.id).toBe("live_resp_1");
    expect(createSpy).toHaveBeenCalledWith(
      {
        conversation: "live_conv_1",
        input: [
          {
            role: "user",
            content: [
              { type: "input_text", text: "Make lighting warmer" },
              { type: "fal.input_artifact", artifact_id: "art_9", revision: 1 },
            ],
          },
        ],
        fal: {
          on_ambiguity: "ask",
          generation_settings_overrides: {
            preferredModels: {
              "text-to-image": "fal-ai/flux/schnell",
            },
            reviewBeforeGenerating: true,
          },
        },
      },
      { timeoutMs: 15_000, idempotencyKey: "gs:create:abc:def" },
    );
    // Reflects Phase 4B Turn 1 fal-ai/flux/schnell smoke test only.
    expect(gateway.getHealth().liveVerified).toBe(true);
  });
});
