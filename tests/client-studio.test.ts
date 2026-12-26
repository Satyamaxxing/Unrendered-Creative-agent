import { describe, expect, it } from "vitest";
import type { AgentResponseDto } from "@/lib/agent/dto";
import {
  canSubmitNewPrompt,
  collectArtifacts,
  composePromptWithFraming,
  createClientIdempotencyKey,
  createInitialClarificationDraft,
  deriveDisplayStatus,
  deriveDownloadAction,
  deriveSessionTitle,
  extractAssistantMessages,
  formatArtifactMeta,
  formatModeBanner,
  getCompletedModelName,
  hasUnresolvedServerTask,
  isRetryableSubmissionError,
  isStaleApprovalMessage,
  resolveApprovalOperation,
  shouldPollResponse,
  toggleClarificationOption,
  upsertResponseSnapshot,
  validateClarificationDraft,
} from "@/lib/client/studio-logic";
import {
  createEmptyStudioState,
  readStudioState,
  writeStudioState,
  type ConversationTurn,
  type StorageLike,
} from "@/lib/client/storage";

function makeDto(overrides: Partial<AgentResponseDto> = {}): AgentResponseDto {
  return {
    id: "resp_1",
    mode: "mock",
    status: "in_progress",
    conversationId: "conv_1",
    phase: "running",
    sequenceNumber: 2,
    isTerminal: false,
    isStopped: false,
    outputText: "Drafting visual.",
    output: [],
    artifacts: [],
    finalArtifacts: [],
    pendingInputs: [],
    pendingSubmission: null,
    activities: [],
    activatedSkills: [],
    error: null,
    modelUsage: null,
    usageCost: null,
    ...overrides,
  };
}

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe("Client studio logic — snapshot replacement, dedupe, recovery, and forms", () => {
  it("appends explicit framing preference without duplicating it", () => {
    const composed = composePromptWithFraming("Brass lamp on travertine", "4:3");
    expect(composed).toContain("Preferred framing: 4:3 editorial landscape.");
    expect(composePromptWithFraming(composed, "16:9")).toBe(composed);
    expect(composePromptWithFraming("Brass lamp", null)).toBe("Brass lamp");
    expect(deriveSessionTitle("  Editorial ceramic mug shot on warm oak counter  ")).toBe(
      "Editorial ceramic mug shot on warm oak counter",
    );
  });

  it("replaces snapshots atomically and ignores stale sequence numbers", () => {
    const initialTurn: ConversationTurn = {
      id: "t1",
      userPrompt: "Mug",
      createdAt: "2026-12-26T00:00:00Z",
      responseId: "resp_1",
      response: makeDto({ sequenceNumber: 3, outputText: "Newer text" }),
      isRefinement: false,
    };

    const staleAttempt = upsertResponseSnapshot(
      [initialTurn],
      makeDto({ sequenceNumber: 2, outputText: "Stale text" }),
    );
    expect(staleAttempt[0]?.response?.outputText).toBe("Newer text");

    const freshAttempt = upsertResponseSnapshot(
      [initialTurn],
      makeDto({
        sequenceNumber: 4,
        status: "completed",
        phase: "finished",
        isTerminal: true,
        isStopped: true,
        outputText: "Final text only",
      }),
    );
    expect(freshAttempt[0]?.response?.outputText).toBe("Final text only");
    expect(freshAttempt[0]?.response?.status).toBe("completed");
  });

  it("prevents duplicate/concurrent submissions while submitting, polling, awaiting input, or recovering", () => {
    const base = createEmptyStudioState("store_1");
    expect(
      canSubmitNewPrompt({
        prompt: "Coffee bag",
        submittingCreate: false,
        submittingAnswer: false,
        recoveryUnavailable: false,
        state: base,
      }),
    ).toBe(true);

    // Submitting lock
    expect(
      canSubmitNewPrompt({
        prompt: "Coffee bag",
        submittingCreate: true,
        submittingAnswer: false,
        recoveryUnavailable: false,
        state: base,
      }),
    ).toBe(false);

    // Uncertain pendingCreate blocks new keys until resolved
    expect(
      canSubmitNewPrompt({
        prompt: "Coffee bag",
        submittingCreate: false,
        submittingAnswer: false,
        recoveryUnavailable: false,
        state: {
          ...base,
          pendingCreate: {
            idempotencyKey: "k1",
            payload: { prompt: "Coffee bag" },
            storeInstanceId: "store_1",
            turnId: "t1",
            createdAt: "2026-12-26T00:00:00Z",
          },
        },
      }),
    ).toBe(false);

    // Restart recovery block
    expect(
      canSubmitNewPrompt({
        prompt: "Coffee bag",
        submittingCreate: false,
        submittingAnswer: false,
        recoveryUnavailable: true,
        state: base,
      }),
    ).toBe(false);

    // Active running response blocks concurrent turn
    const runningState = {
      ...base,
      activeResponseId: "resp_1",
      turns: [
        {
          id: "t1",
          userPrompt: "Mug",
          createdAt: "2026-12-26T00:00:00Z",
          responseId: "resp_1",
          response: makeDto({ isStopped: false, status: "in_progress" }),
          isRefinement: false,
        },
      ],
    };
    expect(
      canSubmitNewPrompt({
        prompt: "Second turn",
        submittingCreate: false,
        submittingAnswer: false,
        recoveryUnavailable: false,
        state: runningState,
      }),
    ).toBe(false);
    expect(shouldPollResponse(runningState.turns[0]!.response)).toBe(true);
    expect(hasUnresolvedServerTask(runningState)).toBe(true);
  });

  it("distinguishes retryable uncertain failures from definitive rejections", () => {
    expect(isRetryableSubmissionError("TIMEOUT", 504)).toBe(true);
    expect(isRetryableSubmissionError("NETWORK_ERROR", 0, true)).toBe(true);
    expect(isRetryableSubmissionError("PROVIDER_UNAVAILABLE", 502)).toBe(true);
    expect(isRetryableSubmissionError("STORAGE_UNAVAILABLE", 503)).toBe(true);
    expect(isRetryableSubmissionError("INSUFFICIENT_CREDITS", 402)).toBe(false);
    expect(isRetryableSubmissionError("MISSING_CREDENTIALS", 503)).toBe(false);
    expect(isRetryableSubmissionError("IDEMPOTENCY_CONFLICT", 409)).toBe(false);
    expect(isRetryableSubmissionError("VALIDATION_ERROR", 400)).toBe(false);
  });

  it("returns truthful download vs open-image actions", () => {
    const svgAction = deriveDownloadAction(
      {
        role: "primary",
        url: "data:image/svg+xml;utf8,%3Csvg%2F%3E",
        mimeType: "image/svg+xml",
        urlExpiresAt: null,
      },
      1,
      "http://localhost:3000",
    );
    expect(svgAction.kind).toBe("download");
    expect(svgAction.filename).toBe("unrendered-take-1.svg");

    const crossOriginAction = deriveDownloadAction(
      {
        role: "primary",
        url: "https://cdn.fal.media/out.png",
        mimeType: "image/png",
        urlExpiresAt: null,
      },
      2,
      "http://localhost:3000",
    );
    expect(crossOriginAction.kind).toBe("open");
    expect(crossOriginAction.label).toBe("Open image");

    const missingAction = deriveDownloadAction(null, 3, "http://localhost:3000");
    expect(missingAction.kind).toBe("unavailable");
  });

  it("collects unique takes in chronological order and handles honest status labels", () => {
    const art = {
      id: "art_1",
      kind: "media" as const,
      mediaType: "image" as const,
      revision: 1 as const,
      producedBy: "op_1",
      isSimulated: true,
      files: [
        {
          role: "primary",
          url: "data:image/svg+xml;utf8,%3Csvg%2F%3E",
          mimeType: "image/svg+xml",
          urlExpiresAt: null,
        },
      ],
    };
    const takes = collectArtifacts([
      {
        id: "t1",
        userPrompt: "A",
        createdAt: "2026-12-26T00:00:00Z",
        responseId: "r1",
        response: makeDto({ id: "r1", artifacts: [art, art] }),
        isRefinement: false,
      },
    ]);
    expect(takes).toHaveLength(1);
    expect(takes[0]?.takeNumber).toBe(1);
    expect(deriveDisplayStatus(null, true)).toBe("submitting");
    expect(formatModeBanner("mock", false)).toBe(
      "Demo mode · Simulated output · No credits used",
    );
    expect(formatModeBanner("live", true)).toBe("Live mode · fal Agent");
    expect(formatModeBanner("live", false)).toBe("Live mode · Unverified");
    expect(createClientIdempotencyKey().length).toBeGreaterThan(8);
  });

  it("resolves approval operations, detects stale pre-approval copy, and formats real model meta", () => {
    const approvalReq = {
      id: "cost_1",
      kind: "approval" as const,
      status: "pending" as const,
      prompt: "Approve generation estimated at $0.003?",
      expiresAt: null,
      target: { itemId: "op_1", revision: 1 },
      acceptedAnswers: ["approve" as const, "reject" as const],
    };
    const waitingDto = makeDto({
      mode: "live",
      phase: "waiting_for_input",
      pendingInputs: [approvalReq],
      output: [
        {
          type: "fal.operation",
          item: {
            id: "op_1",
            kind: "generation",
            name: "fal-ai/flux/schnell",
            status: "queued",
            artifactIds: [],
            error: null,
            progress: null,
          },
        },
      ],
    });

    const resolved = resolveApprovalOperation(waitingDto, approvalReq);
    expect(resolved?.modelName).toBe("fal-ai/flux/schnell");
    expect(resolved?.isPermitted).toBe(true);
    expect(resolveApprovalOperation(makeDto({ output: [] }), approvalReq)).toBeNull();
    expect(
      isStaleApprovalMessage(
        waitingDto,
        "It's waiting for your approval on the card above.",
      ),
    ).toBe(false);

    const completedDto = makeDto({
      mode: "live",
      status: "completed",
      phase: "finished",
      isTerminal: true,
      isStopped: true,
      outputText: "It's waiting for your approval on the card above.",
      artifacts: [
        {
          id: "art_live_1",
          kind: "media",
          mediaType: "image",
          revision: 1,
          producedBy: "op_1",
          isSimulated: false,
          files: [
            {
              role: "images.0",
              url: "https://v3b.fal.media/x.jpg",
              mimeType: "image/jpeg",
              urlExpiresAt: null,
            },
          ],
        },
      ],
      output: [
        {
          type: "fal.operation",
          item: {
            id: "op_1",
            kind: "generation",
            name: "fal-ai/flux/schnell",
            status: "completed",
            artifactIds: ["art_live_1"],
            error: null,
            progress: null,
          },
        },
      ],
    });
    expect(
      isStaleApprovalMessage(completedDto, completedDto.outputText),
    ).toBe(true);
    expect(getCompletedModelName(completedDto)).toBe("fal-ai/flux/schnell");
    expect(
      formatArtifactMeta(
        completedDto.artifacts[0]!.files[0]!,
        false,
        "fal-ai/flux/schnell",
      ),
    ).toBe("fal-ai/flux/schnell · image/jpeg");
    expect(
      formatArtifactMeta(
        { role: "primary", url: "data:image/svg+xml;utf8,x", mimeType: "image/svg+xml", urlExpiresAt: null },
        true,
        "mock_op",
      ),
    ).toBe("image/svg+xml · Simulated");

    // Multi-message completed live turn (mirrors Phase 4D Turn 2): separate cards, no glued text,
    // and no redundant synthetic completion caption when fal emits a post-approval message.
    const twoMessageDto = makeDto({
      mode: "live",
      status: "completed",
      phase: "finished",
      isTerminal: true,
      isStopped: true,
      outputText:
        "Ready to run, hasn't started yet.Approve above.Your edited mug photo is ready above.",
      artifacts: completedDto.artifacts,
      output: [
        {
          type: "message",
          item: {
            id: "msg_pre",
            role: "assistant",
            status: "completed",
            parts: [
              {
                type: "output_text",
                text: "Ready to run, hasn't started yet. Approve above.",
              },
            ],
          },
        },
        {
          type: "message",
          item: {
            id: "msg_post",
            role: "assistant",
            status: "completed",
            parts: [
              {
                type: "output_text",
                text: "Your edited mug photo is ready above.",
              },
            ],
          },
        },
      ],
    });
    const extracted = extractAssistantMessages(twoMessageDto);
    expect(extracted).toHaveLength(2);
    expect(extracted[0]).toMatchObject({
      id: "msg_pre",
      isPreApprovalNote: true,
      showCompletionUpdate: false,
    });
    expect(extracted[1]).toMatchObject({
      id: "msg_post",
      text: "Your edited mug photo is ready above.",
      isPreApprovalNote: false,
      showCompletionUpdate: false,
    });
    expect(extractAssistantMessages(completedDto)).toEqual([
      {
        id: "resp_1_output_text",
        text: "It's waiting for your approval on the card above.",
        isPreApprovalNote: true,
        showCompletionUpdate: true,
      },
    ]);
  });

  it("handles dynamic clarification drafts without auto-selecting options", () => {
    const req = {
      id: "inp_1",
      kind: "clarification" as const,
      status: "pending" as const,
      prompt: "Pick details",
      expiresAt: null,
      questions: [
        {
          id: "q1",
          text: "Backdrop?",
          multiple: false,
          allowText: true,
          options: [
            { id: "o1", label: "Marble", description: null },
            { id: "o2", label: "Oak", description: null },
          ],
        },
        {
          id: "q2",
          text: "Mood?",
          multiple: true,
          allowText: false,
          options: [
            { id: "m1", label: "Soft", description: null },
            { id: "m2", label: "Crisp", description: null },
          ],
        },
      ],
    };

    let draft = createInitialClarificationDraft(req);
    expect(validateClarificationDraft(req, draft).valid).toBe(false);

    draft = toggleClarificationOption(draft, req.questions[0]!, "o1");
    draft = toggleClarificationOption(draft, req.questions[0]!, "o2");
    expect(draft.q1?.selectedOptionIds).toEqual(["o2"]);

    draft = toggleClarificationOption(draft, req.questions[1]!, "m1");
    draft = toggleClarificationOption(draft, req.questions[1]!, "m2");
    expect(draft.q2?.selectedOptionIds).toEqual(["m1", "m2"]);

    const validated = validateClarificationDraft(req, draft);
    expect(validated.valid).toBe(true);
  });

  it("persists and recovers state safely from corrupted storage", () => {
    const storage = makeMemoryStorage();
    storage.setItem("unrendered_studio_v1", "{bad json");
    expect(readStudioState(storage)).toBeNull();

    const state = {
      ...createEmptyStudioState("store_abc"),
      sessionTitle: "Brass lamp",
      conversationId: "conv_1",
    };
    writeStudioState(state, storage);
    expect(readStudioState(storage)?.storeInstanceId).toBe("store_abc");
    expect(readStudioState(storage)?.sessionTitle).toBe("Brass lamp");
  });
});
