import {
  isAgentStopped,
  isAgentTerminal,
  type AgentActivity,
  type AgentArtifact,
  type AgentFailure,
  type AgentGenerationSummary,
  type AgentInputRequest,
  type AgentMessage,
  type AgentOperation,
  type AgentOutputItem,
  type AgentResponseView,
  type AgentStatus,
} from "@fal-ai/client";
import type { AgentMode } from "./config";
import { redactSecrets } from "./errors";

export type AgentPhase =
  | "queued"
  | "running"
  | "waiting_for_input"
  | "cancelling"
  | "finished";

export interface ArtifactFileDto {
  role: string;
  url: string | null;
  mimeType: string;
  urlExpiresAt: string | null;
}

export interface ArtifactDto {
  id: string;
  kind: "media" | "file" | "data" | "composition";
  mediaType: "image" | "video" | "audio" | "3d" | null;
  revision: 1;
  producedBy: string | null;
  files: ArtifactFileDto[];
  isSimulated: boolean;
}

export interface OperationDto {
  id: string;
  kind: string;
  name: string;
  status: AgentOperation["status"];
  artifactIds: string[];
  error: { code: string; message: string } | null;
  progress: {
    completed: number;
    total: number | null;
    message: string | null;
  } | null;
}

export interface QuestionOptionDto {
  id: string;
  label: string;
  description: string | null;
}

export interface ClarificationQuestionDto {
  id: string;
  text: string;
  multiple: boolean;
  allowText: boolean;
  options: QuestionOptionDto[];
}

export type InputRequestDto = {
  id: string;
  status: AgentInputRequest["status"];
  prompt: string;
  expiresAt: string | null;
} & (
  | {
      kind: "clarification";
      questions: ClarificationQuestionDto[];
    }
  | {
      kind: "approval";
      target: { itemId: string; revision: number };
      acceptedAnswers: Array<"approve" | "reject">;
    }
);

export interface MessageBlockDto {
  type: "output_text" | "block";
  text: string;
  kind?: string;
}

export interface MessageDto {
  id: string;
  role: "assistant";
  status: AgentMessage["status"];
  parts: MessageBlockDto[];
}

export type OutputItemDto =
  | { type: "message"; item: MessageDto }
  | { type: "fal.operation"; item: OperationDto }
  | { type: "fal.artifact"; item: ArtifactDto }
  | { type: "fal.input_request"; item: InputRequestDto };

export interface ActivityDto {
  id: string;
  turnId: string;
  kind: "tool" | "reasoning";
  label: string;
  status: "running" | "completed";
  startedAt: number;
  endedAt: number | null;
  durationMs: number | null;
  node?: string;
  toolName?: string;
  content?: string;
}

export interface PendingSubmissionDto {
  inputRequestId: string;
  action: "retry_input";
  error: { code: string; message: string };
}

/**
 * Plain JSON-serializable DTO derived from AgentResponseView.
 * Derived SDK getters (output_text, artifacts, final_artifacts, pending_inputs)
 * are non-enumerable in @fal-ai/client@1.11.0-alpha.4 and MUST be read explicitly.
 */
export interface AgentResponseDto {
  id: string;
  mode: AgentMode;
  status: AgentStatus;
  conversationId: string;
  phase: AgentPhase;
  sequenceNumber: number;
  isTerminal: boolean;
  isStopped: boolean;
  outputText: string;
  output: OutputItemDto[];
  artifacts: ArtifactDto[];
  finalArtifacts: ArtifactDto[];
  pendingInputs: InputRequestDto[];
  pendingSubmission: PendingSubmissionDto | null;
  activities: ActivityDto[];
  activatedSkills: string[];
  error: { code: string; message: string } | null;
  /** Conversation-model token usage only; excludes media generation and auxiliary calls. */
  modelUsage: {
    scope: "conversation_model";
    inputTokens: number | null;
    outputTokens: number | null;
  } | null;
  usageCost: {
    currency: "USD";
    estimated: number | null;
    reserved: number | null;
    settled: number | null;
  } | null;
}

export interface GenerationSummaryDto {
  mode: AgentMode;
  counts: AgentGenerationSummary["counts"];
  costsNanoUsd: AgentGenerationSummary["costsNanoUsd"];
  totalCount: number;
  totalCostNanoUsd: number;
  pricedRequestCount: number;
  unpricedRequestCount: number;
  models: AgentGenerationSummary["models"];
}

/**
 * Allows https:/http: URLs; permits data:image/svg+xml strictly for simulated mock placeholders.
 * Blocks javascript:, vbscript:, data:text/html, and unknown schemes.
 */
export function sanitizeMediaUrl(rawUrl: string, mode: AgentMode): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }
  if (
    mode === "mock" &&
    trimmed.toLowerCase().startsWith("data:image/svg+xml")
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeFailure(
  failure: AgentFailure | null,
): { code: string; message: string } | null {
  if (!failure) {
    return null;
  }
  return {
    code: failure.code,
    message: redactSecrets(failure.message),
  };
}

function normalizeArtifact(artifact: AgentArtifact, mode: AgentMode): ArtifactDto {
  return {
    id: artifact.id,
    kind: artifact.kind,
    mediaType: artifact.media_type ?? null,
    revision: artifact.revision,
    producedBy: artifact.produced_by ?? null,
    isSimulated: mode === "mock",
    files: (artifact.files ?? []).map((file) => ({
      role: file.role,
      url: sanitizeMediaUrl(file.url, mode),
      mimeType: file.mime_type,
      urlExpiresAt: file.url_expires_at ?? null,
    })),
  };
}

function normalizeOperation(operation: AgentOperation): OperationDto {
  return {
    id: operation.id,
    kind: operation.kind,
    name: operation.name,
    status: operation.status,
    artifactIds: [...operation.artifact_ids],
    error: normalizeFailure(operation.error),
    progress: operation.progress
      ? {
          completed: operation.progress.completed,
          total: operation.progress.total ?? null,
          message: operation.progress.message ?? null,
        }
      : null,
  };
}

function normalizeInputRequest(input: AgentInputRequest): InputRequestDto {
  const base = {
    id: input.id,
    status: input.status,
    prompt: input.prompt,
    expiresAt: input.expires_at ?? null,
  };

  if (input.kind === "clarification") {
    return {
      ...base,
      kind: "clarification",
      questions: input.questions.map((q) => ({
        id: q.id,
        text: q.text,
        multiple: q.multiple,
        allowText: q.allow_text,
        options: q.options.map((opt) => ({
          id: opt.id,
          label: opt.label,
          description: opt.description ?? null,
        })),
      })),
    };
  }

  return {
    ...base,
    kind: "approval",
    target: {
      itemId: input.target.item_id,
      revision: input.target.revision,
    },
    acceptedAnswers: [...input.accepted_answers],
  };
}

function normalizeMessage(message: AgentMessage): MessageDto {
  return {
    id: message.id,
    role: message.role,
    status: message.status,
    parts: message.content.map((part) => {
      if (part.type === "output_text") {
        return {
          type: "output_text",
          text: part.text,
        };
      }
      return {
        type: "block",
        kind: part.kind,
        text: part.fallback_text,
      };
    }),
  };
}

function normalizeOutputItem(item: AgentOutputItem, mode: AgentMode): OutputItemDto {
  switch (item.type) {
    case "message":
      return { type: "message", item: normalizeMessage(item) };
    case "fal.operation":
      return { type: "fal.operation", item: normalizeOperation(item) };
    case "fal.artifact":
      return { type: "fal.artifact", item: normalizeArtifact(item, mode) };
    case "fal.input_request":
      return { type: "fal.input_request", item: normalizeInputRequest(item) };
  }
}

function normalizeActivity(activity: AgentActivity): ActivityDto {
  const base: ActivityDto = {
    id: activity.id,
    turnId: activity.turn_id,
    kind: activity.kind,
    label: activity.label,
    status: activity.status,
    startedAt: activity.started_at,
    endedAt: activity.ended_at ?? null,
    durationMs: activity.duration_ms ?? null,
  };
  if (activity.kind === "tool") {
    return {
      ...base,
      node: activity.node,
      ...(activity.name ? { toolName: activity.name } : {}),
    };
  }
  return {
    ...base,
    content: redactSecrets(activity.content),
  };
}

/**
 * Converts an SDK AgentResponseView into a plain JSON-safe DTO.
 * Explicitly reads non-enumerable getters so JSON.stringify(dto) preserves all derived views.
 */
export function toResponseDto(
  view: AgentResponseView,
  mode: AgentMode,
): AgentResponseDto {
  // Explicit getter reads — DO NOT replace with object spread or JSON.stringify(view).
  const outputText = view.output_text;
  const artifacts = view.artifacts;
  const finalArtifacts = view.final_artifacts;
  const pendingInputs = view.pending_inputs;

  const modelUsage = view.fal.model_usage
    ? {
        scope: view.fal.model_usage.scope,
        inputTokens: view.fal.model_usage.input_tokens ?? null,
        outputTokens: view.fal.model_usage.output_tokens ?? null,
      }
    : null;

  const usageCost = view.usage?.cost
    ? {
        currency: view.usage.cost.currency,
        estimated: view.usage.cost.estimated ?? null,
        reserved: view.usage.cost.reserved ?? null,
        settled: view.usage.cost.settled ?? null,
      }
    : null;

  const pendingSubmission: PendingSubmissionDto | null = view.fal
    .pending_submission
    ? {
        inputRequestId: view.fal.pending_submission.input_request_id,
        action: view.fal.pending_submission.action,
        error: {
          code: view.fal.pending_submission.error.code,
          message: redactSecrets(view.fal.pending_submission.error.message),
        },
      }
    : null;

  return {
    id: view.id,
    mode,
    status: view.status,
    conversationId: view.fal.conversation_id,
    phase: view.fal.phase,
    sequenceNumber: view.fal.sequence_number,
    isTerminal: isAgentTerminal(view),
    isStopped: isAgentStopped(view),
    outputText,
    output: view.output.map((item) => normalizeOutputItem(item, mode)),
    artifacts: artifacts.map((artifact) => normalizeArtifact(artifact, mode)),
    finalArtifacts: finalArtifacts.map((artifact) =>
      normalizeArtifact(artifact, mode),
    ),
    pendingInputs: pendingInputs.map(normalizeInputRequest),
    pendingSubmission,
    activities: (view.fal.activities ?? []).map(normalizeActivity),
    activatedSkills: [...(view.fal.activated_skills ?? [])],
    error: normalizeFailure(view.error),
    modelUsage,
    usageCost,
  };
}

export function toGenerationSummaryDto(
  summary: AgentGenerationSummary,
  mode: AgentMode,
): GenerationSummaryDto {
  return {
    mode,
    counts: { ...summary.counts },
    costsNanoUsd: { ...summary.costsNanoUsd },
    totalCount: summary.totalCount,
    totalCostNanoUsd: summary.totalCostNanoUsd,
    pricedRequestCount: summary.pricedRequestCount,
    unpricedRequestCount: summary.unpricedRequestCount,
    models: summary.models.map((m) => ({ ...m })),
  };
}
