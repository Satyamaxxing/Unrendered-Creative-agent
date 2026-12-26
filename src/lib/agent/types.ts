import type { AgentAnswer } from "@fal-ai/client";
import type { AgentMode } from "./config";
import type { AgentResponseDto, GenerationSummaryDto } from "./dto";

export type MockScenario =
  | "happy"
  | "clarify"
  | "approve"
  | "partial_failure"
  | "execution_failure"
  | "pending_submission"
  | "insufficient_credits"
  | "lost_ack";

export interface CreateResponseCommand {
  prompt: string;
  conversationId?: string;
  artifactRef?: {
    artifactId: string;
    revision?: 1;
  };
  onAmbiguity?: "ask";
  reviewBeforeGenerating?: boolean;
  /** Honored strictly by MockAgentGateway; rejected in live mode. */
  mockScenario?: MockScenario;
}

export interface AnswerResponseCommand {
  inputRequestId: string;
  answer: AgentAnswer;
}

export interface GatewayCallOptions {
  idempotencyKey?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface GatewayHealth {
  mode: AgentMode;
  sdkVersion: string;
  credentialsConfigured: boolean;
  liveVerified: boolean;
}

/**
 * Typed boundary separating the real fal Agent SDK from deterministic local mocks.
 */
export interface AgentGateway {
  readonly mode: AgentMode;
  createResponse(
    command: CreateResponseCommand,
    options?: GatewayCallOptions,
  ): Promise<AgentResponseDto>;
  retrieveResponse(
    responseId: string,
    options?: GatewayCallOptions,
  ): Promise<AgentResponseDto>;
  answerResponse(
    responseId: string,
    command: AnswerResponseCommand,
    options?: GatewayCallOptions,
  ): Promise<AgentResponseDto>;
  cancelResponse(
    responseId: string,
    options?: GatewayCallOptions,
  ): Promise<AgentResponseDto>;
  getConversationGenerationSummary(
    conversationId: string,
    options?: GatewayCallOptions,
  ): Promise<GenerationSummaryDto>;
  getHealth(): GatewayHealth;
}
