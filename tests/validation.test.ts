import { describe, expect, it } from "vitest";
import { AppAgentError } from "@/lib/agent/errors";
import {
  validateAnswerRequest,
  validateCreateResponseRequest,
  validateOpaqueId,
} from "@/lib/security/validation";

describe("Request validation", () => {
  it("accepts a valid create request and trims fields", () => {
    const result = validateCreateResponseRequest(
      {
        prompt: "  Minimalist ceramic mug shot  ",
        conversationId: "conv_123",
        artifactRef: { artifactId: "art_1", revision: 1 },
        onAmbiguity: "ask",
        reviewBeforeGenerating: true,
        idempotencyKey: "client-key-1",
        mockScenario: "happy",
      },
      { allowMockScenario: true },
    );
    expect(result.command).toEqual({
      prompt: "Minimalist ceramic mug shot",
      conversationId: "conv_123",
      artifactRef: { artifactId: "art_1", revision: 1 },
      onAmbiguity: "ask",
      reviewBeforeGenerating: true,
      mockScenario: "happy",
    });
  });

  it("rejects empty prompts, previousResponseId, traversal IDs, and live mockScenario", () => {
    expect(() =>
      validateCreateResponseRequest(
        { prompt: "   ", idempotencyKey: "k1" },
        { allowMockScenario: true },
      ),
    ).toThrowError(AppAgentError);

    expect(() =>
      validateCreateResponseRequest(
        { prompt: "Hi", previousResponseId: "resp_1", idempotencyKey: "k1" },
        { allowMockScenario: true },
      ),
    ).toThrowError(AppAgentError);

    expect(() =>
      validateCreateResponseRequest(
        { prompt: "Hi", idempotencyKey: "k1", mockScenario: "happy" },
        { allowMockScenario: false },
      ),
    ).toThrowError(AppAgentError);

    expect(() => validateOpaqueId("../secret", "responseId")).toThrowError(AppAgentError);
    expect(() => validateOpaqueId("bad/id", "responseId")).toThrowError(AppAgentError);
  });

  it("validates clarification and approval answers", () => {
    const approval = validateAnswerRequest({
      inputRequestId: "inp_1",
      idempotencyKey: "ans-1",
      answer: { kind: "approval", decision: "approve" },
    });
    expect(approval.command.answer).toEqual({ kind: "approval", decision: "approve" });

    const clarification = validateAnswerRequest({
      inputRequestId: "inp_2",
      idempotencyKey: "ans-2",
      answer: {
        kind: "answers",
        answers: [
          { questionId: "q1", selectedOptionIds: ["o1"], text: "Matte finish" },
        ],
      },
    });
    expect(clarification.command.answer).toEqual({
      kind: "answers",
      answers: [
        { question_id: "q1", selected_option_ids: ["o1"], text: "Matte finish" },
      ],
    });

    // Empty answer fails
    expect(() =>
      validateAnswerRequest({
        inputRequestId: "inp_2",
        idempotencyKey: "ans-3",
        answer: {
          kind: "answers",
          answers: [{ questionId: "q1", selectedOptionIds: [], text: "   " }],
        },
      }),
    ).toThrowError(AppAgentError);

    // Duplicate questionId fails
    expect(() =>
      validateAnswerRequest({
        inputRequestId: "inp_2",
        idempotencyKey: "ans-4",
        answer: {
          kind: "answers",
          answers: [
            { questionId: "q1", selectedOptionIds: ["o1"] },
            { questionId: "q1", selectedOptionIds: ["o2"] },
          ],
        },
      }),
    ).toThrowError(AppAgentError);
  });
});
