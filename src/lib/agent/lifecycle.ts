import type { AgentResponseDto, InputRequestDto } from "./dto";
import { AppAgentError, redactSecrets } from "./errors";
import { isPermittedGenerationModel } from "./models";
import type {
  AgentGateway,
  AnswerResponseCommand,
  CreateResponseCommand,
} from "./types";
import {
  assertRecoveryStateAvailable,
  fingerprintPayload,
  namespaceProviderIdempotencyKey,
  type IdempotencyBeginResult,
  type IdempotencyLedger,
  type IdempotencyRecord,
} from "../security/idempotency";
import type { SessionOwnershipStore } from "../security/session";

type MaybePromise<T> = T | Promise<T>;

export interface OwnershipStoreAdapter {
  readonly instanceId?: string;
  getInstanceId?(): Promise<string>;
  registerResponse(
    sessionId: string,
    responseId: string,
    conversationId?: string,
  ): MaybePromise<void>;
  registerArtifacts(sessionId: string, artifactIds: string[]): MaybePromise<void>;
  ownsConversation(sessionId: string, conversationId: string): MaybePromise<boolean>;
  ownsResponse(sessionId: string, responseId: string): MaybePromise<boolean>;
  ownsArtifact(sessionId: string, artifactId: string): MaybePromise<boolean>;
}

export interface IdempotencyLedgerAdapter {
  begin(
    providerKey: string,
    payloadHash: string,
  ): MaybePromise<IdempotencyBeginResult>;
  markAccepted(
    providerKey: string,
    responseId: string,
    conversationId?: string,
  ): MaybePromise<void>;
  markUncertain(providerKey: string): MaybePromise<void>;
  releaseRejected(providerKey: string): MaybePromise<void>;
  claimStaleInFlight?(
    providerKey: string,
    staleAfterMs: number,
  ): MaybePromise<boolean>;
  get?(providerKey: string): MaybePromise<IdempotencyRecord | undefined>;
}

const DEFAULT_IN_FLIGHT_WAIT_MS = 6_000;
const DEFAULT_IN_FLIGHT_POLL_MS = 150;
const DEFAULT_IN_FLIGHT_STALE_MS = 45_000;

async function resolveStoreInstanceId(
  store: OwnershipStoreAdapter | SessionOwnershipStore,
): Promise<string> {
  if (typeof store.instanceId === "string" && store.instanceId) {
    return store.instanceId;
  }
  if ("getInstanceId" in store && typeof store.getInstanceId === "function") {
    return store.getInstanceId();
  }
  throw new AppAgentError({
    code: "STORAGE_UNAVAILABLE",
    httpStatus: 503,
    retryable: true,
    userMessage: "Shared session storage instance ID is unavailable.",
  });
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForDistributedResolution(params: {
  ledger: IdempotencyLedgerAdapter | IdempotencyLedger;
  providerKey: string;
  waitMs: number;
  pollMs: number;
  staleAfterMs: number;
}): Promise<
  | { state: "accepted"; responseId: string }
  | { state: "uncertain_retry" }
> {
  const { ledger, providerKey, waitMs, pollMs, staleAfterMs } = params;
  if (typeof ledger.get !== "function") {
    throw new AppAgentError({
      code: "CONFLICT",
      httpStatus: 409,
      retryable: true,
      userMessage:
        "A matching request is already in progress. Wait briefly and check status.",
    });
  }

  const deadline = Date.now() + waitMs;
  while (Date.now() < deadline) {
    await delayMs(pollMs);
    const current = await ledger.get(providerKey);
    if (!current) {
      throw new AppAgentError({
        code: "CONFLICT",
        httpStatus: 409,
        retryable: true,
        userMessage:
          "The previous matching attempt did not complete. Retry safely with your saved request.",
      });
    }
    if (current.status === "accepted" && current.responseId) {
      return { state: "accepted", responseId: current.responseId };
    }
    if (current.status === "uncertain") {
      return { state: "uncertain_retry" };
    }
  }

  if ("claimStaleInFlight" in ledger && typeof ledger.claimStaleInFlight === "function") {
    const claimed = await ledger.claimStaleInFlight(providerKey, staleAfterMs);
    if (claimed) {
      return { state: "uncertain_retry" };
    }
  }

  throw new AppAgentError({
    code: "CONFLICT",
    httpStatus: 409,
    retryable: true,
    userMessage:
      "A matching request is still in progress on another worker. Wait briefly and retry to check status.",
  });
}

const globalForInFlight = globalThis as unknown as {
  __gostudioInFlightCommands?: Map<string, Promise<AgentResponseDto>>;
};

function getInFlightMap(): Map<string, Promise<AgentResponseDto>> {
  if (!globalForInFlight.__gostudioInFlightCommands) {
    globalForInFlight.__gostudioInFlightCommands = new Map();
  }
  return globalForInFlight.__gostudioInFlightCommands;
}

export function resetInFlightMapForTests(): void {
  globalForInFlight.__gostudioInFlightCommands?.clear();
}

function isDefinitivePreAcceptanceRejection(error: unknown): boolean {
  if (!(error instanceof AppAgentError)) return false;
  return (
    error.code === "VALIDATION_ERROR" ||
    error.code === "AUTH_ERROR" ||
    error.code === "INSUFFICIENT_CREDITS" ||
    error.code === "MISSING_CREDENTIALS" ||
    error.code === "INVALID_CONFIG" ||
    error.code === "NOT_FOUND" ||
    error.code === "CONFLICT" ||
    error.code === "IDEMPOTENCY_CONFLICT" ||
    error.code === "APPROVAL_MODEL_UNVERIFIED" ||
    error.code === "MODEL_NOT_PERMITTED"
  );
}

async function registerDtoOwnership(
  store: OwnershipStoreAdapter | SessionOwnershipStore,
  sessionId: string,
  dto: AgentResponseDto,
): Promise<void> {
  await store.registerResponse(sessionId, dto.id, dto.conversationId);
  const artifactIds = [
    ...dto.artifacts.map((a) => a.id),
    ...dto.finalArtifacts.map((a) => a.id),
  ];
  await store.registerArtifacts(sessionId, artifactIds);
}

function conflictError(message: string, responseId?: string): AppAgentError {
  return new AppAgentError({
    code: "CONFLICT",
    httpStatus: 409,
    retryable: false,
    userMessage: message,
    ...(responseId ? { diagnostic: { responseId } } : {}),
  });
}

function validationError(message: string): AppAgentError {
  return new AppAgentError({
    code: "VALIDATION_ERROR",
    httpStatus: 400,
    retryable: false,
    userMessage: message,
  });
}

function findMatchingOperation(
  dto: AgentResponseDto,
  inputRequest: Extract<InputRequestDto, { kind: "approval" }>,
) {
  return dto.output.find(
    (item) =>
      item.type === "fal.operation" &&
      item.item.id === inputRequest.target.itemId,
  );
}

/**
 * Verifies the actual SDK operation model against GoStudio's six permitted models
 * before approving any live generation. Declines are never blocked.
 */
export function verifyLiveApprovalModel(
  dto: AgentResponseDto,
  inputRequest: Extract<InputRequestDto, { kind: "approval" }>,
  command: AnswerResponseCommand,
): void {
  if (
    dto.mode !== "live" ||
    command.answer.kind !== "approval" ||
    command.answer.decision !== "approve"
  ) {
    return;
  }

  const matched = findMatchingOperation(dto, inputRequest);
  if (!matched || matched.type !== "fal.operation") {
    throw new AppAgentError({
      code: "APPROVAL_MODEL_UNVERIFIED",
      httpStatus: 409,
      retryable: false,
      userMessage:
        "Cannot approve this generation because the proposed operation could not be identified in the SDK response. Decline this request safely.",
      diagnostic: { responseId: dto.id },
    });
  }

  const proposedModel = matched.item.name.trim();
  if (!proposedModel) {
    throw new AppAgentError({
      code: "APPROVAL_MODEL_UNVERIFIED",
      httpStatus: 409,
      retryable: false,
      userMessage:
        "Cannot approve this generation because the proposed model name is missing. Decline this request safely.",
      diagnostic: { responseId: dto.id },
    });
  }

  if (!isPermittedGenerationModel(proposedModel)) {
    const safeModelName = redactSecrets(proposedModel).slice(0, 80);
    throw new AppAgentError({
      code: "MODEL_NOT_PERMITTED",
      httpStatus: 403,
      retryable: false,
      userMessage: `Blocked approval: proposed model "${safeModelName}" is not in the permitted 6-model allowlist. Decline this request safely.`,
      diagnostic: { responseId: dto.id },
    });
  }
}

/**
 * Validates a user-submitted answer against the current server-observed response snapshot.
 * Never auto-approves or mutates decisions.
 */
export function validateAnswerAgainstSnapshot(
  dto: AgentResponseDto,
  command: AnswerResponseCommand,
): { isPendingSubmissionRetry: boolean } {
  if (dto.pendingSubmission) {
    if (dto.pendingSubmission.inputRequestId === command.inputRequestId) {
      return { isPendingSubmissionRetry: true };
    }
    throw conflictError(
      "A previous answer is still waiting to resume. Retry that answer with its original idempotency key first.",
      dto.id,
    );
  }

  const inputReq = dto.pendingInputs.find(
    (item) => item.id === command.inputRequestId,
  );
  if (!inputReq || inputReq.status !== "pending") {
    throw conflictError(
      "This question or approval request is no longer pending. Refresh to view the latest state.",
      dto.id,
    );
  }

  if (inputReq.expiresAt) {
    const expiresMs = Date.parse(inputReq.expiresAt);
    if (Number.isFinite(expiresMs) && expiresMs <= Date.now()) {
      throw conflictError(
        "This question or approval request has expired. Refresh to continue.",
        dto.id,
      );
    }
  }

  if (inputReq.kind === "approval") {
    if (command.answer.kind !== "approval") {
      throw validationError("This pending request requires an approval decision.");
    }
    if (!inputReq.acceptedAnswers.includes(command.answer.decision)) {
      throw validationError(
        `Decision "${command.answer.decision}" is not permitted for this approval request.`,
      );
    }
    verifyLiveApprovalModel(dto, inputReq, command);
    return { isPendingSubmissionRetry: false };
  }

  if (command.answer.kind !== "answers") {
    throw validationError("This pending request requires clarification answers.");
  }

  const submittedMap = new Map(
    command.answer.answers.map((entry) => [entry.question_id, entry]),
  );

  for (const submittedId of submittedMap.keys()) {
    if (!inputReq.questions.some((q) => q.id === submittedId)) {
      throw validationError(`Unknown questionId "${submittedId}" for this prompt.`);
    }
  }

  for (const question of inputReq.questions) {
    const submitted = submittedMap.get(question.id);
    if (!submitted) {
      throw validationError(`Missing answer for question "${question.id}".`);
    }

    const validOptionIds = new Set(question.options.map((opt) => opt.id));
    for (const optionId of submitted.selected_option_ids) {
      if (!validOptionIds.has(optionId)) {
        throw validationError(
          `Invalid optionId "${optionId}" for question "${question.id}".`,
        );
      }
    }

    if (!question.multiple && submitted.selected_option_ids.length > 1) {
      throw validationError(
        `Question "${question.id}" accepts at most one selected option.`,
      );
    }

    if (submitted.text !== undefined && !question.allowText) {
      throw validationError(
        `Question "${question.id}" does not accept free-text answers.`,
      );
    }

    if (submitted.selected_option_ids.length === 0 && !submitted.text) {
      throw validationError(
        `Question "${question.id}" requires an option or permitted text answer.`,
      );
    }
  }

  return { isPendingSubmissionRetry: false };
}

export interface LifecycleDeps {
  gateway: AgentGateway;
  store: OwnershipStoreAdapter | SessionOwnershipStore;
  ledger: IdempotencyLedgerAdapter | IdempotencyLedger;
  inFlight?: Map<string, Promise<AgentResponseDto>>;
  /** Optional limiter invoked ONLY for genuinely new (non-replayed) create requests. */
  checkNewCreateRateLimit?: () => MaybePromise<void>;
  /** Tuning hooks for distributed in_flight coordination (defaults safe for serverless). */
  distributedWaitMs?: number;
  distributedPollMs?: number;
  staleInFlightMs?: number;
}

export interface CreateLifecycleResult {
  response: AgentResponseDto;
  replayed: boolean;
}

export async function createOrRecoverResponse(
  params: {
    sessionId: string;
    command: CreateResponseCommand;
    clientIdempotencyKey: string;
    expectedStoreInstanceId?: string;
  },
  deps: LifecycleDeps,
): Promise<CreateLifecycleResult> {
  const { sessionId, command, clientIdempotencyKey, expectedStoreInstanceId } = params;
  const { gateway, store, ledger } = deps;
  const inFlight = deps.inFlight ?? getInFlightMap();

  const currentStoreInstanceId = await resolveStoreInstanceId(store);
  assertRecoveryStateAvailable({
    expectedStoreInstanceId,
    currentStoreInstanceId,
  });

  if (
    command.conversationId &&
    !(await store.ownsConversation(sessionId, command.conversationId))
  ) {
    throw new AppAgentError({
      code: "NOT_FOUND",
      httpStatus: 404,
      retryable: false,
      userMessage: "Conversation not found for this session.",
    });
  }

  if (
    command.artifactRef &&
    !(await store.ownsArtifact(sessionId, command.artifactRef.artifactId))
  ) {
    throw new AppAgentError({
      code: "NOT_FOUND",
      httpStatus: 404,
      retryable: false,
      userMessage: "Referenced artifact not found for this session.",
    });
  }

  const providerKey = namespaceProviderIdempotencyKey({
    sessionId,
    operation: "create",
    clientKey: clientIdempotencyKey,
  });

  const payloadHash = fingerprintPayload({
    op: "create",
    prompt: command.prompt,
    conversationId: command.conversationId ?? null,
    artifactRef: command.artifactRef ?? null,
    onAmbiguity: command.onAmbiguity ?? null,
    reviewBeforeGenerating: command.reviewBeforeGenerating ?? null,
    mockScenario: command.mockScenario ?? null,
  });

  // Atomic reservation (synchronous in memory, Lua EVAL in Upstash Redis).
  const reservation = await ledger.begin(providerKey, payloadHash);

  if (reservation.outcome === "existing") {
    const activePromise = inFlight.get(providerKey);
    if (activePromise) {
      const dto = await activePromise;
      return { response: dto, replayed: true };
    }

    if (reservation.record.status === "accepted" && reservation.record.responseId) {
      const dto = await gateway.retrieveResponse(reservation.record.responseId);
      await registerDtoOwnership(store, sessionId, dto);
      return { response: dto, replayed: true };
    }

    if (reservation.record.status === "in_flight") {
      const resolved = await waitForDistributedResolution({
        ledger,
        providerKey,
        waitMs: deps.distributedWaitMs ?? DEFAULT_IN_FLIGHT_WAIT_MS,
        pollMs: deps.distributedPollMs ?? DEFAULT_IN_FLIGHT_POLL_MS,
        staleAfterMs: deps.staleInFlightMs ?? DEFAULT_IN_FLIGHT_STALE_MS,
      });
      if (resolved.state === "accepted") {
        const dto = await gateway.retrieveResponse(resolved.responseId);
        await registerDtoOwnership(store, sessionId, dto);
        return { response: dto, replayed: true };
      }
      // Fall through to uncertain exact-key retry once claimed/uncertain.
    }

    // Uncertain prior submission (e.g., lost acknowledgement): retry with the EXACT same provider key.
    const retryPromise = (async () => {
      try {
        const dto = await gateway.createResponse(command, {
          idempotencyKey: providerKey,
        });
        await registerDtoOwnership(store, sessionId, dto);
        await ledger.markAccepted(providerKey, dto.id, dto.conversationId);
        return dto;
      } catch (error) {
        if (isDefinitivePreAcceptanceRejection(error)) {
          await ledger.releaseRejected(providerKey);
        } else {
          await ledger.markUncertain(providerKey);
        }
        throw error;
      } finally {
        inFlight.delete(providerKey);
      }
    })();

    inFlight.set(providerKey, retryPromise);
    const dto = await retryPromise;
    return { response: dto, replayed: true };
  }

  // Register executionPromise synchronously right after reservation.outcome === "new"
  // so same-instance callers coalesce onto it immediately; rate check runs pre-provider.
  const executionPromise = (async () => {
    try {
      if (deps.checkNewCreateRateLimit) {
        try {
          await deps.checkNewCreateRateLimit();
        } catch (rateError) {
          await ledger.releaseRejected(providerKey);
          throw rateError;
        }
      }
      const dto = await gateway.createResponse(command, {
        idempotencyKey: providerKey,
      });
      await registerDtoOwnership(store, sessionId, dto);
      await ledger.markAccepted(providerKey, dto.id, dto.conversationId);
      return dto;
    } catch (error) {
      if (isDefinitivePreAcceptanceRejection(error)) {
        await ledger.releaseRejected(providerKey);
      } else {
        await ledger.markUncertain(providerKey);
      }
      throw error;
    } finally {
      inFlight.delete(providerKey);
    }
  })();

  inFlight.set(providerKey, executionPromise);
  const dto = await executionPromise;
  return { response: dto, replayed: false };
}

export async function retrieveOwnedResponse(
  params: {
    sessionId: string;
    responseId: string;
    expectedStoreInstanceId?: string;
  },
  deps: Pick<LifecycleDeps, "gateway" | "store">,
): Promise<AgentResponseDto> {
  const currentStoreInstanceId = await resolveStoreInstanceId(deps.store);
  assertRecoveryStateAvailable({
    expectedStoreInstanceId: params.expectedStoreInstanceId,
    currentStoreInstanceId,
  });

  if (!(await deps.store.ownsResponse(params.sessionId, params.responseId))) {
    throw new AppAgentError({
      code: "NOT_FOUND",
      httpStatus: 404,
      retryable: false,
      userMessage: "Response not found for this session.",
    });
  }

  const dto = await deps.gateway.retrieveResponse(params.responseId);
  await registerDtoOwnership(deps.store, params.sessionId, dto);
  return dto;
}

export async function submitOwnedAnswer(
  params: {
    sessionId: string;
    responseId: string;
    command: AnswerResponseCommand;
    clientIdempotencyKey: string;
    expectedStoreInstanceId?: string;
  },
  deps: LifecycleDeps,
): Promise<CreateLifecycleResult> {
  const {
    sessionId,
    responseId,
    command,
    clientIdempotencyKey,
    expectedStoreInstanceId,
  } = params;
  const { gateway, store, ledger } = deps;
  const inFlight = deps.inFlight ?? getInFlightMap();

  const currentStoreInstanceId = await resolveStoreInstanceId(store);
  assertRecoveryStateAvailable({
    expectedStoreInstanceId,
    currentStoreInstanceId,
  });

  if (!(await store.ownsResponse(sessionId, responseId))) {
    throw new AppAgentError({
      code: "NOT_FOUND",
      httpStatus: 404,
      retryable: false,
      userMessage: "Response not found for this session.",
    });
  }

  const providerKey = namespaceProviderIdempotencyKey({
    sessionId,
    operation: "answer",
    clientKey: clientIdempotencyKey,
  });

  const payloadHash = fingerprintPayload({
    op: "answer",
    responseId,
    inputRequestId: command.inputRequestId,
    answer: command.answer,
  });

  // Atomic reservation before awaiting snapshot or answer call.
  const reservation = await ledger.begin(providerKey, payloadHash);

  if (reservation.outcome === "existing") {
    const activePromise = inFlight.get(providerKey);
    if (activePromise) {
      const dto = await activePromise;
      return { response: dto, replayed: true };
    }

    if (reservation.record.status === "accepted") {
      const dto = await gateway.retrieveResponse(responseId);
      await registerDtoOwnership(store, sessionId, dto);
      return { response: dto, replayed: true };
    }

    if (reservation.record.status === "in_flight") {
      const resolved = await waitForDistributedResolution({
        ledger,
        providerKey,
        waitMs: deps.distributedWaitMs ?? DEFAULT_IN_FLIGHT_WAIT_MS,
        pollMs: deps.distributedPollMs ?? DEFAULT_IN_FLIGHT_POLL_MS,
        staleAfterMs: deps.staleInFlightMs ?? DEFAULT_IN_FLIGHT_STALE_MS,
      });
      if (resolved.state === "accepted") {
        const dto = await gateway.retrieveResponse(resolved.responseId);
        await registerDtoOwnership(store, sessionId, dto);
        return { response: dto, replayed: true };
      }
    }

    // Uncertain answer or pending_submission retry: replay with exact same provider key.
    const retryPromise = (async () => {
      try {
        const dto = await gateway.answerResponse(responseId, command, {
          idempotencyKey: providerKey,
        });
        await registerDtoOwnership(store, sessionId, dto);
        if (dto.pendingSubmission) {
          await ledger.markUncertain(providerKey);
        } else {
          await ledger.markAccepted(providerKey, dto.id, dto.conversationId);
        }
        return dto;
      } catch (error) {
        if (isDefinitivePreAcceptanceRejection(error)) {
          await ledger.releaseRejected(providerKey);
        } else {
          await ledger.markUncertain(providerKey);
        }
        throw error;
      } finally {
        inFlight.delete(providerKey);
      }
    })();

    inFlight.set(providerKey, retryPromise);
    const dto = await retryPromise;
    return { response: dto, replayed: true };
  }

  const answerPromise = (async () => {
    try {
      const current = await gateway.retrieveResponse(responseId);
      await registerDtoOwnership(store, sessionId, current);
      const { isPendingSubmissionRetry } = validateAnswerAgainstSnapshot(
        current,
        command,
      );
      if (isPendingSubmissionRetry) {
        throw conflictError(
          "A previous answer is waiting to resume. Retry with its original idempotency key.",
          responseId,
        );
      }

      const dto = await gateway.answerResponse(responseId, command, {
        idempotencyKey: providerKey,
      });
      await registerDtoOwnership(store, sessionId, dto);
      if (dto.pendingSubmission) {
        await ledger.markUncertain(providerKey);
      } else {
        await ledger.markAccepted(providerKey, dto.id, dto.conversationId);
      }
      return dto;
    } catch (error) {
      if (isDefinitivePreAcceptanceRejection(error)) {
        await ledger.releaseRejected(providerKey);
      } else {
        await ledger.markUncertain(providerKey);
      }
      throw error;
    } finally {
      inFlight.delete(providerKey);
    }
  })();

  inFlight.set(providerKey, answerPromise);
  const dto = await answerPromise;
  return { response: dto, replayed: false };
}
