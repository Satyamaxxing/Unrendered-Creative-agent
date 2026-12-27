"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AgentAnswer } from "@fal-ai/client";
import type { AgentMode } from "@/lib/agent/config";
import type { MockScenario } from "@/lib/agent/types";
import {
  getResponseSnapshot,
  initStudioSession,
  postCreateResponse,
  postLogout,
  postResponseAnswer,
  StudioApiError,
} from "@/lib/client/api";
import {
  BRAND_STATEMENT,
  POLL_INTERVAL_MS,
  type AspectRatioOption,
} from "@/lib/client/constants";
import {
  clearStudioState,
  createEmptyStudioState,
  readStudioState,
  writeStudioState,
  type ConversationTurn,
  type PendingAnswerRecord,
  type PendingCreateRecord,
  type PersistedStudioState,
} from "@/lib/client/storage";
import {
  canSubmitNewPrompt,
  collectArtifacts,
  composePromptWithFraming,
  createClientIdempotencyKey,
  deriveSessionTitle,
  getActiveResponse,
  hasUnresolvedServerTask,
  isRetryableSubmissionError,
  shouldPollResponse,
  upsertResponseSnapshot,
} from "@/lib/client/studio-logic";
import { RecoveryErrorCard } from "./interaction-cards";
import { LightboxModal } from "./lightbox-modal";
import { StudioHeader } from "./studio-header";
import { WelcomeView } from "./welcome-view";
import { WorkspaceView } from "./workspace-view";

interface NoticeError {
  code: string;
  message: string;
  retryable: boolean;
  status?: number;
}

function redirectToLogin(): void {
  // Full document reload clears in-memory React state and re-runs Server Component auth checks.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/login");
}

function describeErrorCard(notice: NoticeError): {
  title: string;
  badge: string;
  isRecoverable: boolean;
  footnote?: string;
} {
  switch (notice.code) {
    case "RECOVERY_UNAVAILABLE":
      return {
        title: "Session state unavailable after restart",
        badge: "Action required",
        isRecoverable: false,
        footnote:
          "Starting fresh clears saved local task references without automatically resubmitting any prior request.",
      };
    case "INSUFFICIENT_CREDITS":
      return {
        title: "Insufficient fal credits",
        badge: "Credits needed",
        isRecoverable: false,
      };
    case "MISSING_CREDENTIALS":
      return {
        title: "Live credentials not configured",
        badge: "Configuration",
        isRecoverable: false,
      };
    case "AUTH_ERROR":
      return {
        title: "Provider access rejected",
        badge: "Access error",
        isRecoverable: false,
      };
    case "IDEMPOTENCY_CONFLICT":
      return {
        title: "Retry key mismatch",
        badge: "Conflict",
        isRecoverable: false,
      };
    case "TIMEOUT":
    case "NETWORK_ERROR":
      return {
        title: "Connection interrupted",
        badge: "Recoverable",
        isRecoverable: true,
        footnote:
          "Stopping locally does not cancel server execution. Retrying reuses your exact original request and idempotency key.",
      };
    case "UNAUTHORIZED":
      return {
        title: "Session expired or invalid",
        badge: "Session",
        isRecoverable: false,
      };
    case "STORAGE_UNAVAILABLE":
      return {
        title: "Shared storage temporarily unavailable",
        badge: "Temporary",
        isRecoverable: true,
        footnote:
          "No new generation was started while storage was unreachable. Retry safely using your saved request.",
      };
    case "RATE_LIMITED":
      return {
        title: "Rate limit reached",
        badge: "Wait briefly",
        isRecoverable: true,
        footnote:
          "In-memory request limits protect the preview credits and reset on server restart; they are not a guaranteed spend cap.",
      };
    default:
      return {
        title: notice.retryable ? "Request paused" : "Could not complete request",
        badge: notice.retryable ? "Recoverable" : "Error",
        isRecoverable: notice.retryable,
      };
  }
}

export function StudioApp({ authEnabled = false }: { authEnabled?: boolean } = {}) {
  const [mode, setMode] = useState<AgentMode | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [liveVerified, setLiveVerified] = useState(false);
  const [storeInstanceId, setStoreInstanceId] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [currentOrigin, setCurrentOrigin] = useState<string | undefined>(undefined);

  const [studioState, setStudioState] = useState<PersistedStudioState>(() =>
    createEmptyStudioState(null),
  );
  const [welcomePrompt, setWelcomePrompt] = useState("");
  const [selectedRatio, setSelectedRatio] = useState<AspectRatioOption["id"] | null>(
    "4:3",
  );
  const [followUpPrompt, setFollowUpPrompt] = useState("");
  const [mockScenario, setMockScenario] = useState<MockScenario>("happy");

  const [submittingCreate, setSubmittingCreate] = useState(false);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [pollHaltedResponseId, setPollHaltedResponseId] = useState<string | null>(null);
  const [recoveryUnavailable, setRecoveryUnavailable] = useState(false);
  const [noticeError, setNoticeError] = useState<NoticeError | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const welcomeTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const followUpTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const epochRef = useRef(0);
  const submitInFlightRef = useRef(false);
  const answerInFlightRef = useRef(false);
  const pollAbortRef = useRef<AbortController | null>(null);
  const studioStateRef = useRef(studioState);

  const commitState = useCallback((next: PersistedStudioState) => {
    studioStateRef.current = next;
    setStudioState(next);
    writeStudioState(next);
  }, []);

  const updateState = useCallback(
    (updater: (prev: PersistedStudioState) => PersistedStudioState) => {
      const next = updater(studioStateRef.current);
      studioStateRef.current = next;
      setStudioState(next);
      writeStudioState(next);
      return next;
    },
    [],
  );

  const bootSession = useCallback(
    async (options: { restoreSaved: boolean }) => {
      const epoch = epochRef.current;
      try {
        const res = await initStudioSession();
        if (epoch !== epochRef.current) return;

        setCurrentOrigin(window.location.origin);
        setMode(res.mode);
        setLiveVerified(res.liveVerified);
        setStoreInstanceId(res.session.storeInstanceId);
        setSessionReady(true);

        if (!options.restoreSaved) {
          const fresh = createEmptyStudioState(res.session.storeInstanceId);
          commitState(fresh);
          setRecoveryUnavailable(false);
          setNoticeError(null);
          return;
        }

        const saved = readStudioState();
        if (!saved) {
          commitState(createEmptyStudioState(res.session.storeInstanceId));
          return;
        }

        const storeChanged =
          saved.storeInstanceId !== null &&
          saved.storeInstanceId !== res.session.storeInstanceId;

        if (storeChanged && hasUnresolvedServerTask(saved)) {
          // Do NOT auto-resubmit or silently erase prior task references after restart.
          studioStateRef.current = saved;
          setStudioState(saved);
          setRecoveryUnavailable(true);
          setNoticeError({
            code: "RECOVERY_UNAVAILABLE",
            message:
              "The server restarted and in-memory recovery state is no longer available. Check prior task status before starting a new generation.",
            retryable: false,
            status: 409,
          });
          return;
        }

        if (storeChanged) {
          commitState(createEmptyStudioState(res.session.storeInstanceId));
          return;
        }

        // Same server store instance — restore conversation, takes, and any pending retry state.
        const restored: PersistedStudioState = {
          ...saved,
          storeInstanceId: res.session.storeInstanceId,
        };
        commitState(restored);
        if (restored.pendingCreate?.lastErrorMessage) {
          setNoticeError({
            code: restored.pendingCreate.lastErrorCode ?? "TIMEOUT",
            message: restored.pendingCreate.lastErrorMessage,
            retryable: true,
          });
        }
      } catch (error) {
        if (epoch !== epochRef.current) return;
        setSessionReady(false);
        if (error instanceof StudioApiError) {
          if (error.code === "AUTH_REQUIRED") {
            redirectToLogin();
            return;
          }
          setNoticeError({
            code: error.code,
            message: error.message,
            retryable: error.retryable,
            status: error.status,
          });
        } else {
          setNoticeError({
            code: "NETWORK_ERROR",
            message: "Unable to initialize a studio session. Check that the server is running.",
            retryable: true,
          });
        }
      }
    },
    [commitState],
  );

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const epoch = epochRef.current;

    initStudioSession(controller.signal)
      .then((res) => {
        if (cancelled || epoch !== epochRef.current) return;

        setCurrentOrigin(window.location.origin);
        setMode(res.mode);
        setLiveVerified(res.liveVerified);
        setStoreInstanceId(res.session.storeInstanceId);
        setSessionReady(true);

        const saved = readStudioState();
        if (!saved) {
          commitState(createEmptyStudioState(res.session.storeInstanceId));
          return;
        }

        const storeChanged =
          saved.storeInstanceId !== null &&
          saved.storeInstanceId !== res.session.storeInstanceId;

        if (storeChanged && hasUnresolvedServerTask(saved)) {
          studioStateRef.current = saved;
          setStudioState(saved);
          setRecoveryUnavailable(true);
          setNoticeError({
            code: "RECOVERY_UNAVAILABLE",
            message:
              "The server restarted and in-memory recovery state is no longer available. Check prior task status before starting a new generation.",
            retryable: false,
            status: 409,
          });
          return;
        }

        if (storeChanged) {
          commitState(createEmptyStudioState(res.session.storeInstanceId));
          return;
        }

        const restored: PersistedStudioState = {
          ...saved,
          storeInstanceId: res.session.storeInstanceId,
        };
        commitState(restored);
        if (restored.pendingCreate?.lastErrorMessage) {
          setNoticeError({
            code: restored.pendingCreate.lastErrorCode ?? "TIMEOUT",
            message: restored.pendingCreate.lastErrorMessage,
            retryable: true,
          });
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        if (cancelled || epoch !== epochRef.current) return;
        setSessionReady(false);
        if (error instanceof StudioApiError) {
          if (error.code === "AUTH_REQUIRED") {
            redirectToLogin();
            return;
          }
          setNoticeError({
            code: error.code,
            message: error.message,
            retryable: error.retryable,
            status: error.status,
          });
        } else {
          setNoticeError({
            code: "NETWORK_ERROR",
            message:
              "Unable to initialize a studio session. Check that the server is running.",
            retryable: true,
          });
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
      pollAbortRef.current?.abort();
    };
  }, [commitState]);

  const activeResponse = useMemo(
    () => getActiveResponse(studioState),
    [studioState],
  );

  const takes = useMemo(
    () => collectArtifacts(studioState.turns),
    [studioState.turns],
  );

  const selectedTake = useMemo(() => {
    if (takes.length === 0) return null;
    if (studioState.selectedArtifactId) {
      const match = takes.find(
        (take) => take.artifact.id === studioState.selectedArtifactId,
      );
      if (match) return match;
    }
    return takes[takes.length - 1] ?? null;
  }, [takes, studioState.selectedArtifactId]);

  const activeResponseId = studioState.activeResponseId;
  const activeResponseNeedsPoll =
    sessionReady &&
    !recoveryUnavailable &&
    !studioState.pendingCreate &&
    !studioState.pendingAnswer &&
    Boolean(activeResponseId) &&
    pollHaltedResponseId !== activeResponseId &&
    (activeResponse === null || shouldPollResponse(activeResponse));
  const isPolling = activeResponseNeedsPoll;

  // Polling loop: replaces snapshots atomically, cleans up on unmount / session reset.
  useEffect(() => {
    if (!activeResponseNeedsPoll || !activeResponseId || !storeInstanceId) {
      return;
    }

    const epoch = epochRef.current;
    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    async function pollOnce() {
      if (cancelled || epoch !== epochRef.current) return;
      const controller = new AbortController();
      pollAbortRef.current?.abort();
      pollAbortRef.current = controller;

      try {
        const result = await getResponseSnapshot({
          responseId: activeResponseId!,
          storeInstanceId: storeInstanceId!,
          signal: controller.signal,
        });
        if (cancelled || epoch !== epochRef.current) return;

        const dto = result.response;
        updateState((prev) => {
          const turns = upsertResponseSnapshot(prev.turns, dto);
          const latestArtifact = dto.artifacts[dto.artifacts.length - 1];
          return {
            ...prev,
            conversationId: dto.conversationId,
            turns,
            selectedArtifactId: latestArtifact?.id ?? prev.selectedArtifactId,
          };
        });

        setNoticeError(null);
        setPollHaltedResponseId(null);

        if (shouldPollResponse(dto)) {
          timerId = setTimeout(() => {
            void pollOnce();
          }, POLL_INTERVAL_MS);
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        if (cancelled || epoch !== epochRef.current) return;
        setPollHaltedResponseId(activeResponseId);

        if (error instanceof StudioApiError) {
          if (error.code === "AUTH_REQUIRED") {
            redirectToLogin();
            return;
          }
          if (error.code === "RECOVERY_UNAVAILABLE") {
            setRecoveryUnavailable(true);
          }
          setNoticeError({
            code: error.code,
            message: error.message,
            retryable: error.retryable,
            status: error.status,
          });
        } else {
          setNoticeError({
            code: "NETWORK_ERROR",
            message: "Lost connection while checking task progress.",
            retryable: true,
          });
        }
      }
    }

    void pollOnce();

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
      pollAbortRef.current?.abort();
    };
  }, [
    activeResponseNeedsPoll,
    activeResponseId,
    storeInstanceId,
    updateState,
  ]);

  const executeCreate = useCallback(
    async (pending: PendingCreateRecord, restorePromptOnFailure: (text: string) => void) => {
      if (submitInFlightRef.current) return;
      submitInFlightRef.current = true;
      setSubmittingCreate(true);
      setNoticeError(null);
      setPollHaltedResponseId(null);
      const epoch = epochRef.current;

      try {
        const result = await postCreateResponse({
          payload: pending.payload,
          idempotencyKey: pending.idempotencyKey,
          storeInstanceId: pending.storeInstanceId,
        });
        if (epoch !== epochRef.current) return;

        const dto = result.response;
        updateState((prev) => {
          const turns = upsertResponseSnapshot(prev.turns, dto, pending.turnId);
          const latestArtifact = dto.artifacts[dto.artifacts.length - 1];
          return {
            ...prev,
            storeInstanceId: result.storeInstanceId,
            conversationId: dto.conversationId,
            activeResponseId: dto.id,
            pendingCreate: null,
            turns,
            selectedArtifactId: latestArtifact?.id ?? prev.selectedArtifactId,
          };
        });
        if (mode === "mock") {
          setMockScenario("happy");
        }
      } catch (error) {
        if (epoch !== epochRef.current) return;
        const apiError =
          error instanceof StudioApiError
            ? error
            : new StudioApiError({
                status: 0,
                code: "NETWORK_ERROR",
                message:
                  "Connection interrupted before confirmation. Retry safely using your saved request.",
                retryable: true,
                isNetworkError: true,
              });

        if (apiError.code === "AUTH_REQUIRED") {
          redirectToLogin();
          return;
        }
        if (apiError.code === "RECOVERY_UNAVAILABLE") {
          setRecoveryUnavailable(true);
          setNoticeError({
            code: apiError.code,
            message: apiError.message,
            retryable: false,
            status: apiError.status,
          });
          return;
        }

        if (
          isRetryableSubmissionError(
            apiError.code,
            apiError.status,
            apiError.isNetworkError,
          )
        ) {
          updateState((prev) => ({
            ...prev,
            pendingCreate: {
              ...pending,
              lastErrorCode: apiError.code,
              lastErrorMessage: apiError.message,
            },
          }));
          setNoticeError({
            code: apiError.code,
            message: apiError.message,
            retryable: true,
            status: apiError.status,
          });
        } else {
          // Definitive non-retryable rejection: release pendingCreate and remove unaccepted turn.
          updateState((prev) => ({
            ...prev,
            pendingCreate: null,
            turns: prev.turns.filter((turn) => turn.id !== pending.turnId),
            sessionTitle:
              prev.turns.filter((turn) => turn.id !== pending.turnId).length === 0
                ? null
                : prev.sessionTitle,
          }));
          restorePromptOnFailure(pending.payload.prompt);
          setNoticeError({
            code: apiError.code,
            message: apiError.message,
            retryable: false,
            status: apiError.status,
          });
        }
      } finally {
        submitInFlightRef.current = false;
        setSubmittingCreate(false);
      }
    },
    [mode, updateState],
  );

  const handleStartFromWelcome = useCallback(() => {
    if (!storeInstanceId || !sessionReady) return;
    if (
      !canSubmitNewPrompt({
        prompt: welcomePrompt,
        submittingCreate,
        submittingAnswer,
        recoveryUnavailable,
        state: studioStateRef.current,
      })
    ) {
      return;
    }

    const composedPrompt = composePromptWithFraming(welcomePrompt, selectedRatio);
    const turnId = `turn-${createClientIdempotencyKey()}`;
    const idempotencyKey = createClientIdempotencyKey();
    const pending: PendingCreateRecord = {
      idempotencyKey,
      storeInstanceId,
      turnId,
      createdAt: new Date().toISOString(),
      payload: {
        prompt: composedPrompt,
        ...(mode === "mock" && mockScenario !== "happy" ? { mockScenario } : {}),
      },
    };
    const turn: ConversationTurn = {
      id: turnId,
      userPrompt: composedPrompt,
      createdAt: pending.createdAt,
      responseId: null,
      response: null,
      isRefinement: false,
    };

    // Persist key + exact payload BEFORE calling POST /api/responses.
    updateState((prev) => ({
      ...prev,
      storeInstanceId,
      sessionTitle: prev.sessionTitle ?? deriveSessionTitle(welcomePrompt),
      turns: [...prev.turns, turn],
      pendingCreate: pending,
    }));
    setWelcomePrompt("");

    void executeCreate(pending, (text) => setWelcomePrompt(text));
  }, [
    executeCreate,
    mockScenario,
    mode,
    recoveryUnavailable,
    selectedRatio,
    sessionReady,
    storeInstanceId,
    submittingAnswer,
    submittingCreate,
    updateState,
    welcomePrompt,
  ]);

  const handleSubmitFollowUp = useCallback(() => {
    if (!storeInstanceId || !sessionReady) return;
    if (
      !canSubmitNewPrompt({
        prompt: followUpPrompt,
        submittingCreate,
        submittingAnswer,
        recoveryUnavailable,
        state: studioStateRef.current,
      })
    ) {
      return;
    }

    const trimmed = followUpPrompt.trim();
    const turnId = `turn-${createClientIdempotencyKey()}`;
    const idempotencyKey = createClientIdempotencyKey();
    const current = studioStateRef.current;
    const pending: PendingCreateRecord = {
      idempotencyKey,
      storeInstanceId,
      turnId,
      createdAt: new Date().toISOString(),
      payload: {
        prompt: trimmed,
        ...(current.conversationId ? { conversationId: current.conversationId } : {}),
        ...(selectedTake
          ? { artifactRef: { artifactId: selectedTake.artifact.id, revision: 1 } }
          : {}),
        ...(mode === "mock" && mockScenario !== "happy" ? { mockScenario } : {}),
      },
    };
    const turn: ConversationTurn = {
      id: turnId,
      userPrompt: trimmed,
      createdAt: pending.createdAt,
      responseId: null,
      response: null,
      isRefinement: Boolean(selectedTake),
    };

    updateState((prev) => ({
      ...prev,
      storeInstanceId,
      turns: [...prev.turns, turn],
      pendingCreate: pending,
    }));
    setFollowUpPrompt("");

    void executeCreate(pending, (text) => setFollowUpPrompt(text));
  }, [
    executeCreate,
    followUpPrompt,
    mockScenario,
    mode,
    recoveryUnavailable,
    selectedTake,
    sessionReady,
    storeInstanceId,
    submittingAnswer,
    submittingCreate,
    updateState,
  ]);

  const handleRetryPendingCreate = useCallback(() => {
    const pending = studioStateRef.current.pendingCreate;
    if (!pending) return;
    void executeCreate(pending, (text) => {
      if (studioStateRef.current.turns.length === 0) {
        setWelcomePrompt(text);
      } else {
        setFollowUpPrompt(text);
      }
    });
  }, [executeCreate]);

  const handleDiscardPendingCreate = useCallback(() => {
    const pending = studioStateRef.current.pendingCreate;
    if (!pending) return;
    const remaining = studioStateRef.current.turns.filter(
      (turn) => turn.id !== pending.turnId,
    );
    updateState((prev) => ({
      ...prev,
      pendingCreate: null,
      turns: remaining,
      sessionTitle: remaining.length === 0 ? null : prev.sessionTitle,
    }));
    if (remaining.length === 0) {
      setWelcomePrompt(pending.payload.prompt);
    } else {
      setFollowUpPrompt(pending.payload.prompt);
    }
    setNoticeError(null);
  }, [updateState]);

  const executeAnswer = useCallback(
    async (pending: PendingAnswerRecord) => {
      if (answerInFlightRef.current) return;
      answerInFlightRef.current = true;
      setSubmittingAnswer(true);
      setNoticeError(null);
      setPollHaltedResponseId(null);
      const epoch = epochRef.current;

      try {
        const result = await postResponseAnswer({
          responseId: pending.responseId,
          payload: pending.payload,
          idempotencyKey: pending.idempotencyKey,
          storeInstanceId: pending.storeInstanceId,
        });
        if (epoch !== epochRef.current) return;

        const dto = result.response;
        const stillPendingSubmission = dto.pendingSubmission !== null;

        updateState((prev) => {
          const turns = upsertResponseSnapshot(prev.turns, dto);
          const latestArtifact = dto.artifacts[dto.artifacts.length - 1];
          return {
            ...prev,
            storeInstanceId: result.storeInstanceId,
            conversationId: dto.conversationId,
            activeResponseId: dto.id,
            turns,
            selectedArtifactId: latestArtifact?.id ?? prev.selectedArtifactId,
            pendingAnswer: stillPendingSubmission
              ? {
                  ...pending,
                  requiresRetryInput: true,
                  lastErrorMessage: dto.pendingSubmission?.error.message,
                }
              : null,
          };
        });
      } catch (error) {
        if (epoch !== epochRef.current) return;
        const apiError =
          error instanceof StudioApiError
            ? error
            : new StudioApiError({
                status: 0,
                code: "NETWORK_ERROR",
                message: "Connection interrupted while sending your response.",
                retryable: true,
                isNetworkError: true,
              });

        if (apiError.code === "AUTH_REQUIRED") {
          redirectToLogin();
          return;
        }
        if (apiError.code === "RECOVERY_UNAVAILABLE") {
          setRecoveryUnavailable(true);
        }

        if (
          isRetryableSubmissionError(
            apiError.code,
            apiError.status,
            apiError.isNetworkError,
          )
        ) {
          updateState((prev) => ({
            ...prev,
            pendingAnswer: {
              ...pending,
              lastErrorMessage: apiError.message,
            },
          }));
        } else if (!pending.requiresRetryInput) {
          updateState((prev) => ({
            ...prev,
            pendingAnswer: null,
          }));
        }

        setNoticeError({
          code: apiError.code,
          message: apiError.message,
          retryable: apiError.retryable,
          status: apiError.status,
        });
      } finally {
        answerInFlightRef.current = false;
        setSubmittingAnswer(false);
      }
    },
    [updateState],
  );

  const handleSubmitAnswer = useCallback(
    (inputRequestId: string, answer: AgentAnswer) => {
      if (!storeInstanceId || !activeResponseId) return;
      const pending: PendingAnswerRecord = {
        responseId: activeResponseId,
        idempotencyKey: createClientIdempotencyKey(),
        storeInstanceId,
        createdAt: new Date().toISOString(),
        requiresRetryInput: false,
        payload: {
          inputRequestId,
          answer,
        },
      };
      updateState((prev) => ({
        ...prev,
        pendingAnswer: pending,
      }));
      void executeAnswer(pending);
    },
    [activeResponseId, executeAnswer, storeInstanceId, updateState],
  );

  const handleRetrySavedAnswer = useCallback(() => {
    const pending = studioStateRef.current.pendingAnswer;
    if (!pending) return;
    void executeAnswer(pending);
  }, [executeAnswer]);

  const handleSignOut = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    epochRef.current += 1;
    pollAbortRef.current?.abort();
    try {
      await postLogout();
    } catch {
      // Navigate to login regardless so stale UI state is cleared.
    } finally {
      clearStudioState();
      redirectToLogin();
    }
  }, [signingOut]);

  const handleNewSession = useCallback(() => {
    epochRef.current += 1;
    pollAbortRef.current?.abort();
    clearStudioState();
    setWelcomePrompt("");
    setFollowUpPrompt("");
    setMockScenario("happy");
    setLightboxOpen(false);
    setPollHaltedResponseId(null);
    setRecoveryUnavailable(false);
    setNoticeError(null);
    setSubmittingCreate(false);
    setSubmittingAnswer(false);
    submitInFlightRef.current = false;
    answerInFlightRef.current = false;
    void bootSession({ restoreSaved: false });
  }, [bootSession]);

  const canSubmitWelcome =
    sessionReady &&
    Boolean(storeInstanceId) &&
    canSubmitNewPrompt({
      prompt: welcomePrompt,
      submittingCreate,
      submittingAnswer,
      recoveryUnavailable,
      state: studioState,
    });

  const canSubmitFollowUp =
    sessionReady &&
    Boolean(storeInstanceId) &&
    canSubmitNewPrompt({
      prompt: followUpPrompt,
      submittingCreate,
      submittingAnswer,
      recoveryUnavailable,
      state: studioState,
    });

  const inWorkspace =
    studioState.turns.length > 0 ||
    studioState.pendingCreate !== null ||
    studioState.activeResponseId !== null;

  // Build independent recovery/error card only when actually applicable.
  let recoveryCard: React.ReactNode = null;
  if (recoveryUnavailable) {
    recoveryCard = (
      <RecoveryErrorCard
        title="Session state unavailable after restart"
        badge="Action required"
        message={
          noticeError?.message ??
          "The local server restarted and in-memory recovery state is no longer available."
        }
        isRecoverable={false}
        onRetry={handleNewSession}
        retryLabel="Start fresh session"
        footnote="No prior prompt is automatically resubmitted."
      />
    );
  } else if (studioState.pendingCreate && !submittingCreate && noticeError) {
    const meta = describeErrorCard(noticeError);
    recoveryCard = (
      <RecoveryErrorCard
        title={meta.title}
        badge={meta.badge}
        message={noticeError.message}
        isRecoverable={true}
        isBusy={submittingCreate}
        onRetry={handleRetryPendingCreate}
        retryLabel="Retry safely"
        onSecondaryAction={handleDiscardPendingCreate}
        secondaryLabel="Adjust description"
        footnote={
          meta.footnote ??
          "Adjusting clears the saved retry reference locally; it does not cancel any server task."
        }
      />
    );
  } else if (
    activeResponse &&
    (activeResponse.status === "failed" ||
      activeResponse.status === "incomplete")
  ) {
    const hasArtifacts = activeResponse.artifacts.length > 0;
    const isPartial =
      hasArtifacts || activeResponse.error?.code === "partial_failure";
    recoveryCard = (
      <RecoveryErrorCard
        title={
          isPartial
            ? "Generation finished with issues"
            : activeResponse.status === "incomplete"
              ? "Generation stopped before finishing"
              : "Generation did not complete"
        }
        badge={isPartial ? "Partial result" : activeResponse.status === "incomplete" ? "Incomplete" : "Failed"}
        message={
          activeResponse.error?.message ??
          (isPartial
            ? "Some work failed, but completed media is retained on the stage."
            : "The task ended without producing a usable image.")
        }
        isRecoverable={false}
        isPartial={isPartial}
        onSecondaryAction={() => {
          const lastPrompt = studioState.turns[studioState.turns.length - 1]?.userPrompt;
          if (lastPrompt) {
            setFollowUpPrompt(lastPrompt);
            followUpTextareaRef.current?.focus();
          }
        }}
        secondaryLabel="Adjust description"
      />
    );
  } else if (noticeError && !studioState.pendingAnswer) {
    const meta = describeErrorCard(noticeError);
    recoveryCard = (
      <RecoveryErrorCard
        title={meta.title}
        badge={meta.badge}
        message={noticeError.message}
        isRecoverable={meta.isRecoverable}
        onRetry={
          !sessionReady
            ? () => void bootSession({ restoreSaved: true })
            : undefined
        }
        retryLabel={!sessionReady ? "Reconnect session" : undefined}
        onSecondaryAction={() => setNoticeError(null)}
        secondaryLabel="Dismiss"
        footnote={meta.footnote}
      />
    );
  }

  return (
    <div
      className={
        inWorkspace
          ? "min-h-screen flex flex-col justify-between bg-surface text-on-surface"
          : "min-h-svh flex flex-col justify-between bg-hero-bg text-hero-ink overflow-x-clip"
      }
    >
      <StudioHeader
        variant={inWorkspace ? "default" : "hero"}
        mode={mode}
        liveVerified={liveVerified}
        onNewSession={handleNewSession}
        authEnabled={authEnabled}
        onSignOut={() => void handleSignOut()}
        disableSignOut={signingOut}
      />

      {inWorkspace ? (
        <WorkspaceView
          mode={mode}
          sessionTitle={studioState.sessionTitle ?? "Creative session"}
          turns={studioState.turns}
          takes={takes}
          selectedTake={selectedTake}
          onSelectTake={(artifactId) =>
            updateState((prev) => ({
              ...prev,
              selectedArtifactId: artifactId,
            }))
          }
          onExpandTake={() => setLightboxOpen(true)}
          activeResponse={activeResponse}
          isSubmittingCreate={submittingCreate}
          isSubmittingAnswer={submittingAnswer}
          isPolling={isPolling}
          hasPendingSubmissionRetry={Boolean(studioState.pendingAnswer)}
          pendingAnswerError={studioState.pendingAnswer?.lastErrorMessage ?? null}
          onSubmitAnswer={handleSubmitAnswer}
          onRetrySavedAnswer={handleRetrySavedAnswer}
          composerPrompt={followUpPrompt}
          onComposerPromptChange={setFollowUpPrompt}
          onSubmitFollowUp={handleSubmitFollowUp}
          canSubmitFollowUp={canSubmitFollowUp}
          mockScenario={mockScenario}
          onMockScenarioChange={setMockScenario}
          composerRef={followUpTextareaRef}
          hasBlockingRecovery={recoveryUnavailable || Boolean(studioState.pendingCreate)}
          recoverySlot={recoveryCard}
          currentOrigin={currentOrigin}
        />
      ) : (
        <WelcomeView
          mode={mode}
          prompt={welcomePrompt}
          onPromptChange={setWelcomePrompt}
          selectedRatio={selectedRatio}
          onSelectRatio={setSelectedRatio}
          mockScenario={mockScenario}
          onMockScenarioChange={setMockScenario}
          onSubmit={handleStartFromWelcome}
          canSubmit={canSubmitWelcome}
          isSubmitting={submittingCreate}
          sessionReady={sessionReady}
          textareaRef={welcomeTextareaRef}
          noticeBanner={recoveryCard}
        />
      )}

      <footer
        className={
          inWorkspace
            ? "w-full py-4 px-4 md:px-8 text-center"
            : "relative z-20 w-full py-3 px-4 md:px-8 text-center"
        }
      >
        <span
          className={
            inWorkspace
              ? "font-label text-[12px] leading-4 text-on-surface-variant"
              : "font-mono text-[11px] leading-4 text-hero-ink/45"
          }
        >
          {inWorkspace
            ? `${BRAND_STATEMENT} · Powered by fal Agent SDK`
            : "Powered by fal Agent SDK"}
        </span>
      </footer>

      <LightboxModal
        take={lightboxOpen ? selectedTake : null}
        onClose={() => setLightboxOpen(false)}
        currentOrigin={currentOrigin}
      />
    </div>
  );
}
