import type { AgentAnswer } from "@fal-ai/client";
import type {
  AgentResponseDto,
  ArtifactDto,
  ArtifactFileDto,
  InputRequestDto,
} from "@/lib/agent/dto";
import type { AgentMode } from "@/lib/agent/config";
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
      takes.push({
        takeNumber: takes.length + 1,
        responseId: response.id,
        conversationId: response.conversationId,
        artifact,
        primaryFile,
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
  const filename = `atelier-vesper-take-${takeNumber}.${ext}`;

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
      ? "Live mode · Connected to fal Agent"
      : "Live mode · Live generation not yet verified";
  }
  return "Demo mode · Simulated output · No credits used";
}

export function formatArtifactMeta(file: ArtifactFileDto | null, isSimulated: boolean): string {
  const parts: string[] = [];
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
