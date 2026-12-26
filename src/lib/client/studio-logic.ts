import type { AgentAnswer } from "@fal-ai/client";
import type {
  AgentResponseDto,
  ArtifactDto,
  ArtifactFileDto,
  InputRequestDto,
  OperationDto,
} from "@/lib/agent/dto";
import type { AgentMode } from "@/lib/agent/config";
import { isPermittedGenerationModel } from "@/lib/agent/models";
import { ASPECT_RATIO_OPTIONS, type AspectRatioOption } from "./constants";
import type { ConversationTurn, PersistedStudioState } from "./storage";

export function composePromptWithFraming(
  rawPrompt: string,
  ratioId: AspectRatioOption["id"] | null,
): string {
  const trimmed = rawPrompt.trim();
  if (!trimmed || !ratioId) {
    return trimmed;
  }
  const option = ASPECT_RATIO_OPTIONS.find((item) => item.id === ratioId);
  if (!option) return trimmed;
  if (trimmed.toLowerCase().includes("preferred framing:")) {
    return trimmed;
  }
  return `${trimmed}\n\n${option.promptHint}`;
}

export function deriveSessionTitle(firstPrompt: string): string {
  const firstLine = firstPrompt.split(/\r?\n/)[0]?.trim() ?? "";
  const cleaned = firstLine.replace(/\s+/g, " ");
  if (!cleaned) return "Untitled visual session";
  if (cleaned.length <= 48) return cleaned;
  const slice = cleaned.slice(0, 48);
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > 20 ? slice.slice(0, lastSpace) : slice).trimEnd()}…`;
}

/**
 * Replaces a response snapshot atomically and ignores stale sequence numbers
 * so out-of-order polls can never duplicate text/activities or revert newer state.
 */
export function upsertResponseSnapshot(
  turns: ConversationTurn[],
  dto: AgentResponseDto,
  targetTurnId?: string,
): ConversationTurn[] {
  const matchIdx = turns.findIndex(
    (turn) =>
      turn.responseId === dto.id ||
      (targetTurnId !== undefined && turn.id === targetTurnId),
  );
  if (matchIdx === -1) {
    return turns;
  }

  const existing = turns[matchIdx]!;
  if (
    existing.response &&
    existing.response.id === dto.id &&
    dto.sequenceNumber < existing.response.sequenceNumber
  ) {
    return turns;
  }

  const updated: ConversationTurn = {
    ...existing,
    responseId: dto.id,
    response: dto,
  };
  return turns.map((turn, idx) => (idx === matchIdx ? updated : turn));
}

export interface StudioTake {
  takeNumber: number;
  responseId: string;
  conversationId: string;
  artifact: ArtifactDto;
  primaryFile: ArtifactFileDto | null;
  modelName: string | null;
}

export function collectArtifacts(turns: ConversationTurn[]): StudioTake[] {
  const seen = new Set<string>();
  const takes: StudioTake[] = [];

  for (const turn of turns) {
    const response = turn.response;
    if (!response) continue;
    for (const artifact of response.artifacts) {
      if (seen.has(artifact.id)) continue;
      seen.add(artifact.id);
      const primaryFile =
        artifact.files.find((file) => file.role === "primary" && file.url) ??
        artifact.files.find((file) => file.url) ??
        artifact.files[0] ??
        null;
      const producerOp = artifact.producedBy
        ? response.output.find(
            (entry) =>
              entry.type === "fal.operation" &&
              entry.item.id === artifact.producedBy,
          )
        : undefined;
      const rawModelName =
        producerOp?.type === "fal.operation" &&
        producerOp.item.kind === "generation" &&
        producerOp.item.name.trim()
          ? producerOp.item.name.trim()
          : null;
      takes.push({
        takeNumber: takes.length + 1,
        responseId: response.id,
        conversationId: response.conversationId,
        artifact,
        primaryFile,
        modelName: rawModelName,
      });
    }
  }

  return takes;
}

export function shouldPollResponse(dto: AgentResponseDto | null): boolean {
  if (!dto) return false;
  if (dto.isStopped) return false;
  return dto.status === "queued" || dto.status === "in_progress";
}

export function isRetryableSubmissionError(
  code: string | undefined,
  status: number | undefined,
  isNetworkError = false,
): boolean {
  if (isNetworkError) return true;
  if (
    code === "TIMEOUT" ||
    code === "STORAGE_UNAVAILABLE" ||
    code === "PROVIDER_UNAVAILABLE" ||
    code === "RATE_LIMITED" ||
    code === "PROTOCOL_ERROR"
  ) {
    return true;
  }
  return status === 502 || status === 504 || status === 429;
}

export function getActiveResponse(
  state: PersistedStudioState,
): AgentResponseDto | null {
  if (!state.activeResponseId) return null;
  for (let i = state.turns.length - 1; i >= 0; i -= 1) {
    const turn = state.turns[i];
    if (turn?.response?.id === state.activeResponseId) {
      return turn.response;
    }
  }
  return null;
}

export function hasActivePendingInteraction(
  state: PersistedStudioState,
): boolean {
  const active = getActiveResponse(state);
  if (!active) return false;
  return (
    active.pendingInputs.length > 0 || active.pendingSubmission !== null
  );
}

export function canSubmitNewPrompt(params: {
  prompt: string;
  submittingCreate: boolean;
  submittingAnswer: boolean;
  recoveryUnavailable: boolean;
  state: PersistedStudioState;
}): boolean {
  if (!params.prompt.trim()) return false;
  if (params.submittingCreate || params.submittingAnswer) return false;
  if (params.recoveryUnavailable) return false;
  if (params.state.pendingCreate !== null) return false;
  if (params.state.pendingAnswer !== null) return false;

  const active = getActiveResponse(params.state);
  if (active && !active.isStopped) return false;
  if (hasActivePendingInteraction(params.state)) return false;

  return true;
}

export function hasUnresolvedServerTask(
  state: PersistedStudioState | null,
): boolean {
  if (!state) return false;
  if (state.pendingCreate || state.pendingAnswer) return true;
  const active = getActiveResponse(state);
  if (!active) return Boolean(state.activeResponseId);
  return shouldPollResponse(active) || active.pendingInputs.length > 0 || active.pendingSubmission !== null;
}

export interface DownloadAction {
  kind: "download" | "open" | "unavailable";
  label: string;
  href: string | null;
  filename: string | null;
}

function extensionFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("svg")) return "svg";
  if (lower.includes("png")) return "png";
  if (lower.includes("jpeg") || lower.includes("jpg")) return "jpg";
  if (lower.includes("webp")) return "webp";
  if (lower.includes("mp4")) return "mp4";
  if (lower.includes("webm")) return "webm";
  return "bin";
}

export function deriveDownloadAction(
  file: ArtifactFileDto | null,
  takeNumber: number,
  currentOrigin?: string,
): DownloadAction {
  if (!file || !file.url) {
    return { kind: "unavailable", label: "File unavailable", href: null, filename: null };
  }

  const ext = extensionFromMime(file.mimeType);
  const filename = `unrendered-take-${takeNumber}.${ext}`;

  if (file.url.startsWith("data:")) {
    return { kind: "download", label: "Download", href: file.url, filename };
  }

  try {
    const parsed = new URL(file.url);
    if (currentOrigin && parsed.origin === currentOrigin) {
      return { kind: "download", label: "Download", href: file.url, filename };
    }
    return { kind: "open", label: "Open image", href: file.url, filename: null };
  } catch {
    return { kind: "unavailable", label: "File unavailable", href: null, filename: null };
  }
}

export interface ClarificationDraftEntry {
  selectedOptionIds: string[];
  text: string;
}

export type ClarificationDraft = Record<string, ClarificationDraftEntry>;

export function createInitialClarificationDraft(
  request: Extract<InputRequestDto, { kind: "clarification" }>,
): ClarificationDraft {
  const draft: ClarificationDraft = {};
  for (const q of request.questions) {
    draft[q.id] = { selectedOptionIds: [], text: "" };
  }
  return draft;
}

export function toggleClarificationOption(
  draft: ClarificationDraft,
  question: Extract<InputRequestDto, { kind: "clarification" }>["questions"][number],
  optionId: string,
): ClarificationDraft {
  const current = draft[question.id] ?? { selectedOptionIds: [], text: "" };
  const exists = current.selectedOptionIds.includes(optionId);
  const nextOptions = question.multiple
    ? exists
      ? current.selectedOptionIds.filter((id) => id !== optionId)
      : [...current.selectedOptionIds, optionId]
    : exists
      ? []
      : [optionId];

  return {
    ...draft,
    [question.id]: {
      ...current,
      selectedOptionIds: nextOptions,
    },
  };
}

export function validateClarificationDraft(
  request: Extract<InputRequestDto, { kind: "clarification" }>,
  draft: ClarificationDraft,
): { valid: true; answer: AgentAnswer } | { valid: false; message: string } {
  const answers: Array<{
    question_id: string;
    selected_option_ids: string[];
    text?: string;
  }> = [];

  for (const q of request.questions) {
    const entry = draft[q.id] ?? { selectedOptionIds: [], text: "" };
    const trimmedText = q.allowText ? entry.text.trim() : "";
    if (entry.selectedOptionIds.length === 0 && !trimmedText) {
      return {
        valid: false,
        message: `Please answer: ${q.text}`,
      };
    }
    answers.push({
      question_id: q.id,
      selected_option_ids: entry.selectedOptionIds,
      ...(trimmedText ? { text: trimmedText } : {}),
    });
  }

  return {
    valid: true,
    answer: {
      kind: "answers",
      answers,
    },
  };
}

export type DisplayStageStatus =
  | "submitting"
  | "queued"
  | "generating"
  | "waiting_for_input"
  | "completed"
  | "failed"
  | "incomplete"
  | "cancelled";

export function deriveDisplayStatus(
  dto: AgentResponseDto | null,
  isSubmitting: boolean,
): DisplayStageStatus {
  if (isSubmitting && !dto) return "submitting";
  if (!dto) return "queued";
  if (dto.phase === "waiting_for_input" || dto.pendingSubmission !== null) {
    return "waiting_for_input";
  }
  if (dto.status === "queued" || dto.phase === "queued") return "queued";
  if (dto.status === "in_progress") return "generating";
  if (dto.status === "completed") return "completed";
  if (dto.status === "incomplete") return "incomplete";
  if (dto.status === "cancelled") return "cancelled";
  return "failed";
}

export function formatStatusLabel(status: DisplayStageStatus): string {
  switch (status) {
    case "submitting":
      return "Submitting";
    case "queued":
      return "Queued";
    case "generating":
      return "Generating";
    case "waiting_for_input":
      return "Waiting for input";
    case "completed":
      return "Completed";
    case "incomplete":
      return "Incomplete";
    case "cancelled":
      return "Cancelled";
    case "failed":
      return "Failed";
  }
}

export function formatModeBanner(
  mode: AgentMode | null,
  liveVerified: boolean,
): string {
  if (mode === "live") {
    return liveVerified
      ? "Live mode · fal Agent"
      : "Live mode · Unverified";
  }
  return "Demo mode · Simulated output · No credits used";
}

export interface ResolvedApprovalOperation {
  operation: OperationDto;
  modelName: string | null;
  isPermitted: boolean;
}

/**
 * Matches an approval request's opaque target.itemId to its actual fal.operation entry.
 * Returns null if the operation cannot be identified from the SDK response snapshot.
 */
export function resolveApprovalOperation(
  dto: AgentResponseDto | null,
  request: Extract<InputRequestDto, { kind: "approval" }>,
): ResolvedApprovalOperation | null {
  if (!dto) return null;
  const matched = dto.output.find(
    (item) =>
      item.type === "fal.operation" &&
      item.item.id === request.target.itemId,
  );
  if (!matched || matched.type !== "fal.operation") {
    return null;
  }
  const trimmedName = matched.item.name.trim();
  const modelName = trimmedName || null;
  return {
    operation: matched.item,
    modelName,
    isPermitted: modelName !== null && isPermittedGenerationModel(modelName),
  };
}

/**
 * Detects when fal leaves its pre-approval assistant message unchanged after the task finishes.
 * Preserves the original agent text honestly while letting the UI add a clear lifecycle label.
 */
export function isStaleApprovalMessage(
  dto: AgentResponseDto | null,
  text: string | undefined,
): boolean {
  if (!dto || !text) return false;
  if (
    dto.status !== "completed" ||
    dto.pendingInputs.length > 0 ||
    dto.pendingSubmission !== null ||
    dto.artifacts.length === 0
  ) {
    return false;
  }
  return /\b(waiting for your approval|hasn't started|before you approve|pending approval|awaiting approval)\b/i.test(
    text,
  );
}

export interface AssistantMessageEntry {
  id: string;
  text: string;
  isPreApprovalNote: boolean;
  showCompletionUpdate: boolean;
}

/**
 * Extracts individual assistant messages from dto.output so multiple message items
 * are never concatenated without spacing (as fal's output_text getter does).
 * Falls back to dto.outputText when no structured message items are present.
 */
export function extractAssistantMessages(
  dto: AgentResponseDto | null,
): AssistantMessageEntry[] {
  if (!dto) return [];
  const rawMessages: Array<{ id: string; text: string }> = [];

  for (const entry of dto.output) {
    if (entry.type !== "message" || entry.item.role !== "assistant") continue;
    const text = entry.item.parts
      .map((part) => part.text.trim())
      .filter(Boolean)
      .join("\n\n")
      .trim();
    if (text) {
      rawMessages.push({ id: entry.item.id, text });
    }
  }

  if (rawMessages.length === 0) {
    const fallback = dto.outputText.trim();
    if (fallback) {
      rawMessages.push({ id: `${dto.id}_output_text`, text: fallback });
    }
  }

  const lastIndex = rawMessages.length - 1;
  return rawMessages.map((msg, idx) => {
    const stale = isStaleApprovalMessage(dto, msg.text);
    const hasLaterMessage = idx < lastIndex;
    return {
      id: msg.id,
      text: msg.text,
      isPreApprovalNote: stale,
      // Only append the synthetic completion caption when fal did not emit a follow-up message.
      showCompletionUpdate: stale && !hasLaterMessage,
    };
  });
}

/**
 * Finds the latest completed generation operation model name for truthful status display.
 */
export function getCompletedModelName(dto: AgentResponseDto | null): string | null {
  if (!dto) return null;
  for (let i = dto.output.length - 1; i >= 0; i -= 1) {
    const entry = dto.output[i];
    if (
      entry?.type === "fal.operation" &&
      entry.item.kind === "generation" &&
      entry.item.status === "completed" &&
      entry.item.name.trim()
    ) {
      return entry.item.name.trim();
    }
  }
  return null;
}

export function formatArtifactMeta(
  file: ArtifactFileDto | null,
  isSimulated: boolean,
  modelName?: string | null,
): string {
  const parts: string[] = [];
  if (modelName && !isSimulated) {
    parts.push(modelName);
  }
  if (file?.mimeType) {
    parts.push(file.mimeType);
  }
  if (isSimulated) {
    parts.push("Simulated");
  }
  return parts.join(" · ");
}

export function createClientIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `av-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}
