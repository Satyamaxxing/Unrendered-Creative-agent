import type { AgentAnswer } from "@fal-ai/client";
import { AppAgentError } from "../agent/errors";
import type {
  AnswerResponseCommand,
  CreateResponseCommand,
  MockScenario,
} from "../agent/types";
import { validateClientIdempotencyKey } from "./idempotency";

const MAX_PROMPT_LENGTH = 4_000;
const MAX_OPAQUE_ID_LENGTH = 200;
const MAX_ANSWERS = 20;
const MAX_OPTIONS_PER_ANSWER = 20;
const MAX_ANSWER_TEXT_LENGTH = 2_000;

const ALLOWED_MOCK_SCENARIOS = new Set<MockScenario>([
  "happy",
  "clarify",
  "approve",
  "partial_failure",
  "execution_failure",
  "pending_submission",
  "insufficient_credits",
  "lost_ack",
]);

function validationError(message: string): AppAgentError {
  return new AppAgentError({
    code: "VALIDATION_ERROR",
    httpStatus: 400,
    retryable: false,
    userMessage: message,
  });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateOpaqueId(value: unknown, fieldName: string): string {
  if (typeof value !== "string") {
    throw validationError(`${fieldName} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_OPAQUE_ID_LENGTH) {
    throw validationError(
      `${fieldName} must be between 1 and ${MAX_OPAQUE_ID_LENGTH} characters.`,
    );
  }
  if (/[\r\n\u0000-\u001f\u007f/\\?#]/.test(trimmed) || trimmed.includes("..")) {
    throw validationError(`${fieldName} contains invalid characters.`);
  }
  return trimmed;
}

export interface ValidatedCreateRequest {
  command: CreateResponseCommand;
  idempotencyKey: string;
}

export function validateCreateResponseRequest(
  raw: unknown,
  options: { allowMockScenario: boolean },
): ValidatedCreateRequest {
  if (!isPlainObject(raw)) {
    throw validationError("Request body must be a JSON object.");
  }

  if (typeof raw.prompt !== "string") {
    throw validationError("prompt must be a string.");
  }
  const prompt = raw.prompt.trim();
  if (!prompt) {
    throw validationError("Please describe what you would like to create.");
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    throw validationError(`prompt must be at most ${MAX_PROMPT_LENGTH} characters.`);
  }

  const idempotencyKey = validateClientIdempotencyKey(raw.idempotencyKey);

  if (raw.previousResponseId !== undefined) {
    throw validationError(
      "previousResponseId is not supported; continue conversations using conversationId.",
    );
  }

  const command: CreateResponseCommand = { prompt };

  if (raw.conversationId !== undefined && raw.conversationId !== null) {
    command.conversationId = validateOpaqueId(raw.conversationId, "conversationId");
  }

  if (raw.artifactRef !== undefined && raw.artifactRef !== null) {
    if (!isPlainObject(raw.artifactRef)) {
      throw validationError("artifactRef must be an object.");
    }
    const artifactId = validateOpaqueId(raw.artifactRef.artifactId, "artifactRef.artifactId");
    const revision = raw.artifactRef.revision;
    if (revision !== undefined && revision !== 1) {
      throw validationError("artifactRef.revision must be 1 when provided.");
    }
    command.artifactRef = {
      artifactId,
      ...(revision === 1 ? { revision: 1 } : {}),
    };
  }

  if (raw.onAmbiguity !== undefined && raw.onAmbiguity !== null) {
    if (raw.onAmbiguity !== "ask") {
      throw validationError('onAmbiguity only supports "ask".');
    }
    command.onAmbiguity = "ask";
  }

  if (raw.reviewBeforeGenerating !== undefined) {
    if (typeof raw.reviewBeforeGenerating !== "boolean") {
      throw validationError("reviewBeforeGenerating must be a boolean.");
    }
    command.reviewBeforeGenerating = raw.reviewBeforeGenerating;
  }

  if (raw.mockScenario !== undefined && raw.mockScenario !== null) {
    if (!options.allowMockScenario) {
      throw validationError("mockScenario is only allowed in mock mode.");
    }
    if (
      typeof raw.mockScenario !== "string" ||
      !ALLOWED_MOCK_SCENARIOS.has(raw.mockScenario as MockScenario)
    ) {
      throw validationError("Unsupported mockScenario value.");
    }
    command.mockScenario = raw.mockScenario as MockScenario;
  }

  return { command, idempotencyKey };
}

export interface ValidatedAnswerRequest {
  command: AnswerResponseCommand;
  idempotencyKey: string;
}

export function validateAnswerRequest(raw: unknown): ValidatedAnswerRequest {
  if (!isPlainObject(raw)) {
    throw validationError("Request body must be a JSON object.");
  }

  const inputRequestId = validateOpaqueId(raw.inputRequestId, "inputRequestId");
  const idempotencyKey = validateClientIdempotencyKey(raw.idempotencyKey);

  if (!isPlainObject(raw.answer)) {
    throw validationError("answer must be an object.");
  }

  let answer: AgentAnswer;
  if (raw.answer.kind === "approval") {
    if (raw.answer.decision !== "approve" && raw.answer.decision !== "reject") {
      throw validationError('Approval decision must be "approve" or "reject".');
    }
    answer = { kind: "approval", decision: raw.answer.decision };
  } else if (raw.answer.kind === "answers") {
    if (
      !Array.isArray(raw.answer.answers) ||
      raw.answer.answers.length < 1 ||
      raw.answer.answers.length > MAX_ANSWERS
    ) {
      throw validationError(`answers must contain between 1 and ${MAX_ANSWERS} items.`);
    }

    const seenQuestions = new Set<string>();
    const validatedAnswers = raw.answer.answers.map((entry, idx) => {
      if (!isPlainObject(entry)) {
        throw validationError(`answers[${idx}] must be an object.`);
      }
      const questionId = validateOpaqueId(
        entry.questionId ?? entry.question_id,
        `answers[${idx}].questionId`,
      );
      if (seenQuestions.has(questionId)) {
        throw validationError(`Duplicate answer for questionId "${questionId}".`);
      }
      seenQuestions.add(questionId);

      const rawOptions = entry.selectedOptionIds ?? entry.selected_option_ids;
      if (!Array.isArray(rawOptions)) {
        throw validationError(`answers[${idx}].selectedOptionIds must be an array.`);
      }
      if (rawOptions.length > MAX_OPTIONS_PER_ANSWER) {
        throw validationError(
          `answers[${idx}].selectedOptionIds cannot exceed ${MAX_OPTIONS_PER_ANSWER} options.`,
        );
      }
      const seenOptions = new Set<string>();
      const selectedOptionIds = rawOptions.map((opt, optIdx) => {
        const optionId = validateOpaqueId(
          opt,
          `answers[${idx}].selectedOptionIds[${optIdx}]`,
        );
        if (seenOptions.has(optionId)) {
          throw validationError(`Duplicate optionId "${optionId}" in answers[${idx}].`);
        }
        seenOptions.add(optionId);
        return optionId;
      });

      let text: string | undefined;
      if (entry.text !== undefined) {
        if (typeof entry.text !== "string") {
          throw validationError(`answers[${idx}].text must be a string.`);
        }
        const trimmed = entry.text.trim();
        if (trimmed.length > MAX_ANSWER_TEXT_LENGTH) {
          throw validationError(
            `answers[${idx}].text must be at most ${MAX_ANSWER_TEXT_LENGTH} characters.`,
          );
        }
        if (trimmed.length > 0) {
          text = trimmed;
        }
      }

      if (selectedOptionIds.length === 0 && !text) {
        throw validationError(
          `answers[${idx}] must select at least one option or provide text.`,
        );
      }

      return {
        question_id: questionId,
        selected_option_ids: selectedOptionIds,
        ...(text !== undefined ? { text } : {}),
      };
    });

    answer = {
      kind: "answers",
      answers: validatedAnswers,
    };
  } else {
    throw validationError('answer.kind must be "approval" or "answers".');
  }

  return {
    command: { inputRequestId, answer },
    idempotencyKey,
  };
}
