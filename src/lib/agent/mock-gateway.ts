import {
  AgentRequestError,
  type AgentAnswer,
  type AgentArtifact,
  type AgentInputRequest,
  type AgentOutputItem,
  type AgentResponse,
  type AgentResponseView,
} from "@fal-ai/client";
import { createHash } from "node:crypto";
import { FAL_AGENT_SDK_VERSION } from "./config";
import type { MockKvAdapter } from "../storage/state-store";
import { toResponseDto, type AgentResponseDto } from "./dto";
import { AppAgentError, normalizeAgentError } from "./errors";
import type {
  AgentGateway,
  AnswerResponseCommand,
  CreateResponseCommand,
  GatewayCallOptions,
  MockScenario,
} from "./types";

/**
 * Mirrors @fal-ai/client@1.11.0-alpha.4's agentResponseView() by attaching
 * non-enumerable derived getters so mock tests exercise exact DTO serialization.
 */
export function buildMockResponseView(raw: AgentResponse): AgentResponseView {
  return Object.defineProperties({ ...raw }, {
    output_text: {
      enumerable: false,
      get() {
        return raw.output
          .filter((item) => item.type === "message")
          .flatMap((item) => (item.type === "message" ? item.content : []))
          .filter((part) => part.type === "output_text")
          .map((part) => (part.type === "output_text" ? part.text : ""))
          .join("");
      },
    },
    artifacts: {
      enumerable: false,
      get() {
        return raw.output.filter((item) => item.type === "fal.artifact");
      },
    },
    final_artifacts: {
      enumerable: false,
      get() {
        return raw.fal.final_artifact_ids
          .map((id) => raw.output.find((item) => item.id === id))
          .filter((item): item is AgentArtifact => item?.type === "fal.artifact");
      },
    },
    pending_inputs: {
      enumerable: false,
      get() {
        return raw.fal.pending_input_ids
          .map((id) => raw.output.find((item) => item.id === id))
          .filter(
            (item): item is AgentInputRequest =>
              item?.type === "fal.input_request",
          );
      },
    },
  }) as AgentResponseView;
}

function buildSimulatedSvgDataUrl(label: string, variant: number): string {
  const safeLabel = label.replace(/[<>&"']/g, "").slice(0, 48);
  const palettes = [
    ["#e5e7eb", "#1f2937"],
    ["#f5ebe0", "#5c4033"],
    ["#e0f2fe", "#0c4a6e"],
  ];
  const pair = palettes[variant % palettes.length] ?? palettes[0]!;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="${pair[0]}"/><rect x="64" y="64" width="672" height="672" rx="24" fill="none" stroke="${pair[1]}" stroke-width="4" stroke-dasharray="10 10"/><text x="400" y="370" text-anchor="middle" font-family="sans-serif" font-size="28" fill="${pair[1]}">SIMULATED MOCK ARTIFACT</text><text x="400" y="420" text-anchor="middle" font-family="sans-serif" font-size="22" fill="${pair[1]}">${safeLabel}</text><text x="400" y="470" text-anchor="middle" font-family="sans-serif" font-size="16" fill="${pair[1]}">No fal API call or credit used</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface MockRecord {
  id: string;
  conversationId: string;
  prompt: string;
  scenario: MockScenario;
  pollCount: number;
  revision: number;
  isRefinement: boolean;
  answered: boolean;
  pendingSubmissionRetried: boolean;
  lostAckThrown: boolean;
  cancelled: boolean;
  lastDecision?: "approve" | "reject";
  idempotencyBodyHash?: string;
  lastSnapshot: AgentResponse;
}

function hashBody(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function inferScenario(command: CreateResponseCommand): MockScenario {
  if (command.mockScenario) {
    return command.mockScenario;
  }
  if (command.reviewBeforeGenerating) {
    return "approve";
  }
  const lower = command.prompt.toLowerCase();
  if (lower.includes("[clarify]")) return "clarify";
  if (lower.includes("[approve]")) return "approve";
  if (lower.includes("[partial]")) return "partial_failure";
  if (lower.includes("[fail]")) return "execution_failure";
  if (lower.includes("[credits]")) return "insufficient_credits";
  if (lower.includes("[retry-input]")) return "pending_submission";
  if (lower.includes("[lost-ack]")) return "lost_ack";
  return "happy";
}

function makeArtifact(record: MockRecord): AgentArtifact {
  const id = `mock_art_${record.id}`;
  return {
    id,
    type: "fal.artifact",
    kind: "media",
    media_type: "image",
    revision: 1,
    produced_by: `mock_op_${record.id}`,
    files: [
      {
        role: "primary",
        url: buildSimulatedSvgDataUrl(record.prompt, record.revision),
        mime_type: "image/svg+xml",
        url_expires_at: null,
      },
    ],
  };
}

function makeInitialSnapshot(record: MockRecord): AgentResponse {
  return {
    id: record.id,
    status: "queued",
    output: [],
    error: null,
    usage: null,
    fal: {
      conversation_id: record.conversationId,
      phase: "queued",
      sequence_number: 0,
      pending_input_ids: [],
      final_artifact_ids: [],
      activities: [],
      activated_skills: [],
    },
  };
}

function advanceRecord(record: MockRecord): AgentResponse {
  if (record.cancelled || record.lastSnapshot.fal.pending_submission) {
    return record.lastSnapshot;
  }
  const now = Date.now();
  const baseText = record.isRefinement
    ? `Mock refinement complete for "${record.prompt.slice(0, 60)}". (Simulated — no fal API call made.)`
    : `Mock image generated for "${record.prompt.slice(0, 60)}". (Simulated — no fal API call made.)`;

  if (
    (record.scenario === "clarify" ||
      record.scenario === "approve" ||
      record.scenario === "pending_submission") &&
    !record.answered
  ) {
    const reqId = `mock_inp_${record.id}`;
    const inputRequest: AgentInputRequest =
      record.scenario === "clarify"
        ? {
            id: reqId,
            type: "fal.input_request",
            status: "pending",
            kind: "clarification",
            prompt: "A couple of details will help shape the image direction.",
            questions: [
              {
                id: "q_surface",
                text: "Which backdrop style do you prefer?",
                multiple: false,
                allow_text: true,
                options: [
                  { id: "opt_marble", label: "Warm marble" },
                  { id: "opt_studio", label: "Minimal white sweep" },
                ],
              },
              {
                id: "q_mood",
                text: "Which lighting moods should be included?",
                multiple: true,
                allow_text: false,
                options: [
                  { id: "opt_soft", label: "Soft daylight" },
                  { id: "opt_dramatic", label: "Dramatic shadows" },
                ],
              },
            ],
          }
        : {
            id: reqId,
            type: "fal.input_request",
            status: "pending",
            kind: "approval",
            prompt:
              "Mock approval checkpoint: confirm before starting simulated image generation.",
            target: { item_id: `mock_plan_${record.id}`, revision: 1 },
            accepted_answers: ["approve", "reject"],
          };

    const operationItem =
      record.scenario === "approve"
        ? {
            id: `mock_plan_${record.id}`,
            type: "fal.operation" as const,
            kind: "image_generation",
            name: "Simulated image generation",
            status: "queued" as const,
            artifact_ids: [] as string[],
            error: null,
          }
        : null;

    record.lastSnapshot = {
      id: record.id,
      status: "in_progress",
      output: operationItem ? [operationItem, inputRequest] : [inputRequest],
      error: null,
      usage: null,
      fal: {
        conversation_id: record.conversationId,
        phase: "waiting_for_input",
        sequence_number: 1,
        pending_input_ids: [reqId],
        final_artifact_ids: [],
        activities: [
          {
            id: `act_plan_${record.id}`,
            turn_id: `turn_${record.id}_1`,
            kind: "tool",
            node: "planner",
            name: "draft_direction",
            label: "Prepared creative direction (mock)",
            status: "completed",
            started_at: now - 1200,
            ended_at: now - 200,
            duration_ms: 1000,
          },
        ],
      },
    };
    return record.lastSnapshot;
  }

  // First poll moves queued -> running; second poll settles (or after answer).
  if (record.pollCount === 1 && !record.answered) {
    record.lastSnapshot = {
      id: record.id,
      status: "in_progress",
      output: [
        {
          id: `mock_op_${record.id}`,
          type: "fal.operation",
          kind: "image_generation",
          name: "Simulated image generation",
          status: "in_progress",
          artifact_ids: [],
          error: null,
          progress: { completed: 1, total: 2, message: "Composing scene (mock)" },
        },
      ],
      error: null,
      usage: null,
      fal: {
        conversation_id: record.conversationId,
        phase: "running",
        sequence_number: 1,
        pending_input_ids: [],
        final_artifact_ids: [],
        activities: [
          {
            id: `act_gen_${record.id}`,
            turn_id: `turn_${record.id}_1`,
            kind: "tool",
            node: "generator",
            name: "mock_generate_image",
            label: "Generating simulated concept image",
            status: "running",
            started_at: now - 800,
          },
        ],
      },
    };
    return record.lastSnapshot;
  }

  if (record.scenario === "approve" && record.lastDecision === "reject") {
    record.lastSnapshot = {
      id: record.id,
      status: "completed",
      output: [
        {
          id: `mock_msg_${record.id}`,
          type: "message",
          role: "assistant",
          status: "completed",
          content: [
            {
              type: "output_text",
              text: "Generation declined at approval checkpoint. No artifact created (mock).",
              annotations: [],
            },
          ],
        },
      ],
      error: null,
      usage: null,
      fal: {
        conversation_id: record.conversationId,
        phase: "finished",
        sequence_number: 3,
        pending_input_ids: [],
        final_artifact_ids: [],
      },
    };
    return record.lastSnapshot;
  }

  if (record.scenario === "execution_failure") {
    record.lastSnapshot = {
      id: record.id,
      status: "failed",
      output: [
        {
          id: `mock_op_${record.id}`,
          type: "fal.operation",
          kind: "image_generation",
          name: "Simulated image generation",
          status: "failed",
          artifact_ids: [],
          error: {
            code: "mock_generation_error",
            message: "Simulated execution failure — no media generated.",
          },
        },
      ],
      error: {
        code: "mock_generation_error",
        message: "Simulated execution failure — no media generated.",
      },
      usage: null,
      fal: {
        conversation_id: record.conversationId,
        phase: "finished",
        sequence_number: 2,
        pending_input_ids: [],
        final_artifact_ids: [],
      },
    };
    return record.lastSnapshot;
  }

  if (record.scenario === "partial_failure") {
    const artifact = makeArtifact(record);
    record.lastSnapshot = {
      id: record.id,
      status: "failed",
      output: [
        {
          id: `mock_msg_${record.id}`,
          type: "message",
          role: "assistant",
          status: "completed",
          content: [
            {
              type: "output_text",
              text: "One simulated image completed, while a second variation failed.",
              annotations: [],
            },
          ],
        },
        {
          id: `mock_op_${record.id}`,
          type: "fal.operation",
          kind: "image_generation",
          name: "Simulated image #1",
          status: "completed",
          artifact_ids: [artifact.id],
          error: null,
        },
        {
          id: `mock_op_${record.id}_2`,
          type: "fal.operation",
          kind: "image_generation",
          name: "Simulated image #2",
          status: "failed",
          artifact_ids: [],
          error: {
            code: "mock_variation_failed",
            message: "Simulated failure on second variation.",
          },
        },
        artifact,
      ],
      error: {
        code: "partial_failure",
        message: "Response ended with one failed operation; completed media is retained.",
      },
      usage: null,
      fal: {
        conversation_id: record.conversationId,
        phase: "finished",
        sequence_number: 3,
        pending_input_ids: [],
        final_artifact_ids: [],
      },
    };
    return record.lastSnapshot;
  }

  const artifact = makeArtifact(record);
  const output: AgentOutputItem[] = [
    {
      id: `mock_msg_${record.id}`,
      type: "message",
      role: "assistant",
      status: "completed",
      content: [
        {
          type: "output_text",
          text: baseText,
          annotations: [],
        },
      ],
    },
    {
      id: `mock_op_${record.id}`,
      type: "fal.operation",
      kind: "image_generation",
      name: "Simulated image generation",
      status: "completed",
      artifact_ids: [artifact.id],
      error: null,
    },
    artifact,
  ];

  record.lastSnapshot = {
    id: record.id,
    status: "completed",
    output,
    error: null,
    usage: null,
    fal: {
      conversation_id: record.conversationId,
      phase: "finished",
      sequence_number: record.answered ? 4 : 2,
      pending_input_ids: [],
      final_artifact_ids: [],
      model_usage: {
        scope: "conversation_model",
        input_tokens: 120,
        output_tokens: 45,
      },
      activities: [
        {
          id: `act_gen_${record.id}`,
          turn_id: `turn_${record.id}_1`,
          kind: "tool",
          node: "generator",
          name: "mock_generate_image",
          label: "Generated simulated concept image",
          status: "completed",
          started_at: now - 1500,
          ended_at: now - 100,
          duration_ms: 1400,
        },
      ],
    },
  };
  return record.lastSnapshot;
}

/**
 * Deterministic zero-cost mock implementation of AgentGateway.
 * Never imports credentials and never performs any network request.
 * Pass `kv` to share mock state across serverless instances via Upstash Redis.
 */
export function createMockAgentGateway(options?: {
  kv?: MockKvAdapter | null;
}): AgentGateway {
  const kv = options?.kv ?? null;
  let seq = 0;
  const records = new Map<string, MockRecord>();
  const idempotencyMap = new Map<string, { responseId: string; bodyHash: string }>();

  async function nextSeq(): Promise<number> {
    if (kv) return kv.incr("seq");
    seq += 1;
    return seq;
  }

  async function getRecord(responseId: string): Promise<MockRecord | null> {
    if (kv) return kv.getJson<MockRecord>(`resp:${responseId}`);
    return records.get(responseId) ?? null;
  }

  async function saveRecord(record: MockRecord): Promise<void> {
    if (kv) {
      await kv.setJson(`resp:${record.id}`, record);
      return;
    }
    records.set(record.id, record);
  }

  async function getIdem(
    key: string,
  ): Promise<{ responseId: string; bodyHash: string } | null> {
    if (kv) return kv.getJson<{ responseId: string; bodyHash: string }>(`idem:${key}`);
    return idempotencyMap.get(key) ?? null;
  }

  async function setIdem(
    key: string,
    entry: { responseId: string; bodyHash: string },
  ): Promise<boolean> {
    if (kv) return kv.setJsonNx(`idem:${key}`, entry);
    if (idempotencyMap.has(key)) return false;
    idempotencyMap.set(key, entry);
    return true;
  }

  async function overwriteIdem(
    key: string,
    entry: { responseId: string; bodyHash: string },
  ): Promise<void> {
    if (kv) {
      await kv.setJson(`idem:${key}`, entry);
      return;
    }
    idempotencyMap.set(key, entry);
  }

  function toDto(raw: AgentResponse): AgentResponseDto {
    return toResponseDto(buildMockResponseView(raw), "mock");
  }

  return {
    mode: "mock",

    async createResponse(command: CreateResponseCommand, options?: GatewayCallOptions) {
      const scenario = inferScenario(command);
      if (scenario === "insufficient_credits") {
        throw normalizeAgentError(
          new AgentRequestError(
            Object.assign(new Error("Insufficient credits (simulated)"), {
              status: 402,
            }),
            { idempotencyKey: options?.idempotencyKey },
          ),
          { method: "responses.create", idempotencyKey: options?.idempotencyKey },
        );
      }

      const bodyHash = hashBody({
        prompt: command.prompt,
        conversationId: command.conversationId ?? null,
        artifactRef: command.artifactRef ?? null,
        onAmbiguity: command.onAmbiguity ?? null,
        reviewBeforeGenerating: command.reviewBeforeGenerating ?? null,
      });

      if (options?.idempotencyKey) {
        const existing = await getIdem(options.idempotencyKey);
        if (existing) {
          if (existing.bodyHash !== bodyHash) {
            throw new AppAgentError({
              code: "IDEMPOTENCY_CONFLICT",
              httpStatus: 409,
              retryable: false,
              userMessage:
                "Idempotency key was already used with a different request body (mock).",
            });
          }
          const rec = await getRecord(existing.responseId);
          if (rec) {
            return toDto(rec.lastSnapshot);
          }
        }
      }

      const currentSeq = await nextSeq();
      const id = `mock_resp_${currentSeq}`;
      const conversationId = command.conversationId ?? `mock_conv_${currentSeq}`;
      const record: MockRecord = {
        id,
        conversationId,
        prompt: command.prompt,
        scenario,
        pollCount: 0,
        revision: currentSeq,
        isRefinement: Boolean(command.artifactRef || command.conversationId),
        answered: false,
        pendingSubmissionRetried: false,
        lostAckThrown: false,
        cancelled: false,
        idempotencyBodyHash: bodyHash,
        lastSnapshot: null as unknown as AgentResponse,
      };
      record.lastSnapshot = makeInitialSnapshot(record);

      if (options?.idempotencyKey) {
        const claimed = await setIdem(options.idempotencyKey, {
          responseId: id,
          bodyHash,
        });
        if (!claimed) {
          const raced = await getIdem(options.idempotencyKey);
          if (raced) {
            if (raced.bodyHash !== bodyHash) {
              throw new AppAgentError({
                code: "IDEMPOTENCY_CONFLICT",
                httpStatus: 409,
                retryable: false,
                userMessage:
                  "Idempotency key was already used with a different request body (mock).",
              });
            }
            const existingRec = await getRecord(raced.responseId);
            if (existingRec) {
              return toDto(existingRec.lastSnapshot);
            }
          }
        }
      }

      if (scenario === "lost_ack" && !record.lostAckThrown) {
        record.lostAckThrown = true;
        await saveRecord(record);
        throw normalizeAgentError(
          new AgentRequestError(
            new DOMException("Simulated timeout after server acceptance", "TimeoutError"),
            { idempotencyKey: options?.idempotencyKey },
          ),
          { method: "responses.create", idempotencyKey: options?.idempotencyKey },
        );
      }

      await saveRecord(record);
      return toDto(record.lastSnapshot);
    },

    async retrieveResponse(responseId: string) {
      const record = await getRecord(responseId);
      if (!record) {
        throw new AppAgentError({
          code: "NOT_FOUND",
          httpStatus: 404,
          retryable: false,
          userMessage: "Mock response not found.",
          diagnostic: { method: "responses.retrieve", responseId },
        });
      }
      record.pollCount += 1;
      const snapshot = advanceRecord(record);
      await saveRecord(record);
      return toDto(snapshot);
    },

    async answerResponse(
      responseId: string,
      command: AnswerResponseCommand,
      options?: GatewayCallOptions,
    ) {
      const record = await getRecord(responseId);
      if (!record) {
        throw new AppAgentError({
          code: "NOT_FOUND",
          httpStatus: 404,
          retryable: false,
          userMessage: "Mock response not found.",
          diagnostic: { method: "responses.answer", responseId },
        });
      }

      const answerKey = options?.idempotencyKey
        ? `ans:${responseId}:${options.idempotencyKey}`
        : undefined;
      const bodyHash = hashBody(command);

      if (answerKey) {
        const prev = await getIdem(answerKey);
        if (prev && prev.bodyHash !== bodyHash) {
          throw new AppAgentError({
            code: "IDEMPOTENCY_CONFLICT",
            httpStatus: 409,
            retryable: false,
            userMessage: "Answer idempotency key reused with a different body (mock).",
          });
        }
        await overwriteIdem(answerKey, { responseId, bodyHash });
      }

      if (record.scenario === "pending_submission" && !record.pendingSubmissionRetried) {
        record.pendingSubmissionRetried = true;
        record.lastSnapshot = {
          ...record.lastSnapshot,
          fal: {
            ...record.lastSnapshot.fal,
            pending_submission: {
              input_request_id: command.inputRequestId,
              action: "retry_input",
              error: {
                code: "mock_resume_failed",
                message: "Answer saved, but resuming the turn failed (mock). Retry the same answer.",
              },
            },
          },
        };
        await saveRecord(record);
        return toDto(record.lastSnapshot);
      }

      const answer: AgentAnswer = command.answer;
      if (answer.kind === "approval") {
        record.lastDecision = answer.decision;
      }
      record.answered = true;
      record.lastSnapshot = {
        ...record.lastSnapshot,
        status: "in_progress",
        fal: {
          ...record.lastSnapshot.fal,
          phase: "running",
          sequence_number: record.lastSnapshot.fal.sequence_number + 1,
          pending_input_ids: [],
          pending_submission: undefined,
        },
      };
      await saveRecord(record);
      return toDto(record.lastSnapshot);
    },

    async cancelResponse(responseId: string) {
      const record = await getRecord(responseId);
      if (!record) {
        throw new AppAgentError({
          code: "NOT_FOUND",
          httpStatus: 404,
          retryable: false,
          userMessage: "Mock response not found.",
          diagnostic: { method: "responses.cancel", responseId },
        });
      }
      record.cancelled = true;
      record.lastSnapshot = {
        ...record.lastSnapshot,
        status: "cancelled",
        fal: {
          ...record.lastSnapshot.fal,
          phase: "finished",
          sequence_number: record.lastSnapshot.fal.sequence_number + 1,
          pending_input_ids: [],
          pending_submission: undefined,
        },
      };
      await saveRecord(record);
      return toDto(record.lastSnapshot);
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
        sdkVersion: FAL_AGENT_SDK_VERSION,
        credentialsConfigured: false,
        liveVerified: false,
      };
    },
  };
}
