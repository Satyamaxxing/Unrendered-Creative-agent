import type { AgentAnswer } from "@fal-ai/client";
import type { AgentResponseDto } from "@/lib/agent/dto";
import type { MockScenario } from "@/lib/agent/types";
import { STUDIO_STORAGE_KEY } from "./constants";

export interface ConversationTurn {
  id: string;
  userPrompt: string;
  createdAt: string;
  responseId: string | null;
  response: AgentResponseDto | null;
  isRefinement: boolean;
}

export interface PersistedCreatePayload {
  prompt: string;
  conversationId?: string;
  artifactRef?: {
    artifactId: string;
    revision: 1;
  };
  onAmbiguity?: "ask";
  mockScenario?: MockScenario;
}

export interface PendingCreateRecord {
  idempotencyKey: string;
  payload: PersistedCreatePayload;
  storeInstanceId: string;
  turnId: string;
  createdAt: string;
  lastErrorCode?: string;
  lastErrorMessage?: string;
}

export interface PersistedAnswerPayload {
  inputRequestId: string;
  answer: AgentAnswer;
}

export interface PendingAnswerRecord {
  responseId: string;
  idempotencyKey: string;
  payload: PersistedAnswerPayload;
  storeInstanceId: string;
  createdAt: string;
  requiresRetryInput: boolean;
  lastErrorMessage?: string;
}

export interface PersistedStudioState {
  version: 1;
  storeInstanceId: string | null;
  sessionTitle: string | null;
  conversationId: string | null;
  activeResponseId: string | null;
  selectedArtifactId: string | null;
  turns: ConversationTurn[];
  pendingCreate: PendingCreateRecord | null;
  pendingAnswer: PendingAnswerRecord | null;
}

export function createEmptyStudioState(
  storeInstanceId: string | null = null,
): PersistedStudioState {
  return {
    version: 1,
    storeInstanceId,
    sessionTitle: null,
    conversationId: null,
    activeResponseId: null,
    selectedArtifactId: null,
    turns: [],
    pendingCreate: null,
    pendingAnswer: null,
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getBrowserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readStudioState(
  storage: StorageLike | null = getBrowserStorage(),
): PersistedStudioState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STUDIO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedStudioState>;
    if (parsed.version !== 1 || !Array.isArray(parsed.turns)) {
      return null;
    }
    return {
      version: 1,
      storeInstanceId:
        typeof parsed.storeInstanceId === "string" ? parsed.storeInstanceId : null,
      sessionTitle:
        typeof parsed.sessionTitle === "string" ? parsed.sessionTitle : null,
      conversationId:
        typeof parsed.conversationId === "string" ? parsed.conversationId : null,
      activeResponseId:
        typeof parsed.activeResponseId === "string"
          ? parsed.activeResponseId
          : null,
      selectedArtifactId:
        typeof parsed.selectedArtifactId === "string"
          ? parsed.selectedArtifactId
          : null,
      turns: parsed.turns,
      pendingCreate: parsed.pendingCreate ?? null,
      pendingAnswer: parsed.pendingAnswer ?? null,
    };
  } catch {
    return null;
  }
}

function stripLargeMockUrls(state: PersistedStudioState): PersistedStudioState {
  return {
    ...state,
    turns: state.turns.map((turn) => {
      if (!turn.response) return turn;
      return {
        ...turn,
        response: {
          ...turn.response,
          artifacts: turn.response.artifacts.map((art) => ({
            ...art,
            files: art.files.map((file) => ({
              ...file,
              url: file.url?.startsWith("data:") ? null : file.url,
            })),
          })),
        },
      };
    }),
  };
}

export function writeStudioState(
  state: PersistedStudioState,
  storage: StorageLike | null = getBrowserStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Retry once without inline data URLs if quota is exceeded; keeps IDs and keys intact.
    try {
      storage.setItem(
        STUDIO_STORAGE_KEY,
        JSON.stringify(stripLargeMockUrls(state)),
      );
    } catch {
      // Best-effort persistence only.
    }
  }
}

export function clearStudioState(
  storage: StorageLike | null = getBrowserStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(STUDIO_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted browser modes.
  }
}
