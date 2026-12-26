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
  type IdempotencyLedger,
} from "../security/idempotency";
import type { SessionOwnershipStore } from "../security/session";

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

function registerDtoOwnership(
  store: SessionOwnershipStore,
  sessionId: string,
  dto: AgentResponseDto,
): void {
  store.registerResponse(sessionId, dto.id, dto.conversationId);
  const artifactIds = [
    ...dto.artifacts.map((a) => a.id),
    ...dto.finalArtifacts.map((a) => a.id),
  ];
  store.registerArtifacts(sessionId, artifactIds);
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
  store: SessionOwnershipStore;
  ledger: IdempotencyLedger;
  inFlight?: Map<string, Promise<AgentResponseDto>>;
  /** Optional limiter invoked ONLY for genuinely new (non-replayed) create requests. */
  checkNewCreateRateLimit?: () => void;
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

  assertRecoveryStateAvailable({
    expectedStoreInstanceId,
    currentStoreInstanceId: store.instanceId,
  });

  if (command.conversationId && !store.ownsConversation(sessionId, command.conversationId)) {
    throw new AppAgentError({
      code: "NOT_FOUND",
      httpStatus: 404,
      retryable: false,
      userMessage: "Conversation not found for this session.",
    });
  }

  if (command.artifactRef && !store.ownsArtifact(sessionId, command.artifactRef.artifactId)) {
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

  // Synchronous reservation before any await prevents concurrent duplicate jobs.
  const reservation = ledger.begin(providerKey, payloadHash);

  if (reservation.outcome === "existing") {
    const activePromise = inFlight.get(providerKey);
    if (activePromise) {
      const dto = await activePromise;
      return { response: dto, replayed: true };
    }

    if (reservation.record.status === "accepted" && reservation.record.responseId) {
      const dto = await gateway.retrieveResponse(reservation.record.responseId);
      registerDtoOwnership(store, sessionId, dto);
      return { response: dto, replayed: true };
    }

    // Uncertain prior submission (e.g., lost acknowledgement): retry with the EXACT same provider key.
    const retryPromise = (async () => {
      try {
        const dto = await gateway.createResponse(command, {
          idempotencyKey: providerKey,
        });
        registerDtoOwnership(store, sessionId, dto);
        ledger.markAccepted(providerKey, dto.id, dto.conversationId);
        return dto;
      } catch (error) {
        if (isDefinitivePreAcceptanceRejection(error)) {
          ledger.releaseRejected(providerKey);
        } else {
          ledger.markUncertain(providerKey);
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

  if (deps.checkNewCreateRateLimit) {
    try {
      deps.checkNewCreateRateLimit();
    } catch (error) {
      ledger.releaseRejected(providerKey);
      throw error;
    }
  }

  const executionPromise = (async () => {
    try {
      const dto = await gateway.createResponse(command, {
        idempotencyKey: providerKey,
      });
      registerDtoOwnership(store, sessionId, dto);
      ledger.markAccepted(providerKey, dto.id, dto.conversationId);
      return dto;
    } catch (error) {
      if (isDefinitivePreAcceptanceRejection(error)) {
        ledger.releaseRejected(providerKey);
      } else {
        ledger.markUncertain(providerKey);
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
  assertRecoveryStateAvailable({
    expectedStoreInstanceId: params.expectedStoreInstanceId,
    currentStoreInstanceId: deps.store.instanceId,
  });

  if (!deps.store.ownsResponse(params.sessionId, params.responseId)) {
    throw new AppAgentError({
      code: "NOT_FOUND",
      httpStatus: 404,
      retryable: false,
      userMessage: "Response not found for this session.",
    });
  }

  const dto = await deps.gateway.retrieveResponse(params.responseId);
  registerDtoOwnership(deps.store, params.sessionId, dto);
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

  assertRecoveryStateAvailable({
    expectedStoreInstanceId,
    currentStoreInstanceId: store.instanceId,
  });

  if (!store.ownsResponse(sessionId, responseId)) {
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

  // Synchronous reservation before awaiting snapshot or answer call.
  const reservation = ledger.begin(providerKey, payloadHash);

  if (reservation.outcome === "existing") {
    const activePromise = inFlight.get(providerKey);
    if (activePromise) {
      const dto = await activePromise;
      return { response: dto, replayed: true };
    }

    if (reservation.record.status === "accepted") {
      const dto = await gateway.retrieveResponse(responseId);
      registerDtoOwnership(store, sessionId, dto);
      return { response: dto, replayed: true };
    }

    // Uncertain answer or pending_submission retry: replay with exact same provider key.
    const retryPromise = (async () => {
      try {
        const dto = await gateway.answerResponse(responseId, command, {
          idempotencyKey: providerKey,
        });
        registerDtoOwnership(store, sessionId, dto);
        if (dto.pendingSubmission) {
          ledger.markUncertain(providerKey);
        } else {
          ledger.markAccepted(providerKey, dto.id, dto.conversationId);
        }
        return dto;
      } catch (error) {
        if (isDefinitivePreAcceptanceRejection(error)) {
          ledger.releaseRejected(providerKey);
        } else {
          ledger.markUncertain(providerKey);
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
      registerDtoOwnership(store, sessionId, current);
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
      registerDtoOwnership(store, sessionId, dto);
      if (dto.pendingSubmission) {
        ledger.markUncertain(providerKey);
      } else {
        ledger.markAccepted(providerKey, dto.id, dto.conversationId);
      }
      return dto;
    } catch (error) {
      if (isDefinitivePreAcceptanceRejection(error)) {
        ledger.releaseRejected(providerKey);
      } else {
        ledger.markUncertain(providerKey);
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
