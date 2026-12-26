import {
  createFalClient,
  type AgentClient,
  type AgentRequest,
} from "@fal-ai/client";
import {
  FAL_AGENT_SDK_VERSION,
  assertServerRuntime,
  type AgentRuntimeConfig,
} from "./config";
import { toGenerationSummaryDto, toResponseDto } from "./dto";
import { normalizeAgentError } from "./errors";
import type {
  AgentGateway,
  AnswerResponseCommand,
  CreateResponseCommand,
  GatewayCallOptions,
} from "./types";

export interface FalGatewayDeps {
  client?: AgentClient;
  config: AgentRuntimeConfig;
}

function buildAgentRequest(
  command: CreateResponseCommand,
  config: AgentRuntimeConfig,
): AgentRequest {
  const input: AgentRequest["input"] = command.artifactRef
    ? [
        {
          role: "user",
          content: [
            { type: "input_text", text: command.prompt },
            {
              type: "fal.input_artifact",
              artifact_id: command.artifactRef.artifactId,
              ...(command.artifactRef.revision
                ? { revision: command.artifactRef.revision }
                : {}),
            },
          ],
        },
      ]
    : command.prompt;

  const falOptions: NonNullable<AgentRequest["fal"]> = {};
  if (command.onAmbiguity) {
    falOptions.on_ambiguity = command.onAmbiguity;
  }

  // Server-enforced live safeguards: never allow clients to disable reviewBeforeGenerating
  // or override the server-validated preferred text-to-image model.
  const reviewBeforeGenerating = config.enforceReviewBeforeGenerating
    ? true
    : command.reviewBeforeGenerating;

  falOptions.generation_settings_overrides = {
    preferredModels: {
      "text-to-image": config.preferredImageModel,
    },
    ...(reviewBeforeGenerating !== undefined
      ? { reviewBeforeGenerating }
      : {}),
  };

  return {
    input,
    ...(command.conversationId ? { conversation: command.conversationId } : {}),
    fal: falOptions,
  };
}

/**
 * Server-only adapter wrapping @fal-ai/client@1.11.0-alpha.4.
 * Instantiating this gateway performs zero network calls; the SDK client is initialized lazily.
 */
export function createFalAgentGateway(deps: FalGatewayDeps): AgentGateway {
  assertServerRuntime("src/lib/agent/fal-gateway.ts");

  let clientInstance: AgentClient | null = deps.client ?? null;

  function getClient(): AgentClient {
    if (clientInstance) {
      return clientInstance;
    }
    clientInstance = createFalClient({
      credentials: deps.config.credentials,
      retry: { maxRetries: 3 },
    }).agent;
    return clientInstance;
  }

  function buildOptions(options?: GatewayCallOptions) {
    return {
      timeoutMs: options?.timeoutMs ?? deps.config.timeoutMs,
      ...(options?.signal ? { signal: options.signal } : {}),
      ...(options?.idempotencyKey
        ? { idempotencyKey: options.idempotencyKey }
        : {}),
    };
  }

  return {
    mode: "live",

    async createResponse(command, options) {
      if (command.mockScenario !== undefined) {
        throw normalizeAgentError(
          new TypeError("mockScenario is only supported when FAL_AGENT_MODE=mock."),
          { method: "responses.create" },
        );
      }
      try {
        const view = await getClient().responses.create(
          buildAgentRequest(command, deps.config),
          buildOptions(options),
        );
        return toResponseDto(view, "live");
      } catch (error) {
        throw normalizeAgentError(error, {
          method: "responses.create",
          idempotencyKey: options?.idempotencyKey,
        });
      }
    },

    async retrieveResponse(responseId, options) {
      try {
        const view = await getClient().responses.retrieve(
          responseId,
          buildOptions(options),
        );
        return toResponseDto(view, "live");
      } catch (error) {
        throw normalizeAgentError(error, {
          method: "responses.retrieve",
          responseId,
          isReadOnly: true,
        });
      }
    },

    async answerResponse(responseId, command: AnswerResponseCommand, options) {
      try {
        const view = await getClient().responses.answer(
          responseId,
          {
            input_request_id: command.inputRequestId,
            answer: command.answer,
          },
          buildOptions(options),
        );
        return toResponseDto(view, "live");
      } catch (error) {
        throw normalizeAgentError(error, {
          method: "responses.answer",
          responseId,
          idempotencyKey: options?.idempotencyKey,
        });
      }
    },

    async cancelResponse(responseId, options) {
      try {
        const view = await getClient().responses.cancel(
          responseId,
          buildOptions(options),
        );
        return toResponseDto(view, "live");
      } catch (error) {
        throw normalizeAgentError(error, {
          method: "responses.cancel",
          responseId,
        });
      }
    },

    async getConversationGenerationSummary(conversationId, options) {
      try {
        const summary = await getClient().conversations.generationSummary(
          conversationId,
          {
            timeoutMs: options?.timeoutMs ?? deps.config.timeoutMs,
            ...(options?.signal ? { signal: options.signal } : {}),
          },
        );
        return toGenerationSummaryDto(summary, "live");
      } catch (error) {
        throw normalizeAgentError(error, {
          method: "conversations.generationSummary",
          isReadOnly: true,
        });
      }
    },

    getHealth() {
      return {
        mode: "live",
        sdkVersion: FAL_AGENT_SDK_VERSION,
        credentialsConfigured: deps.config.credentialsConfigured,
        // True reflects Phase 4B single Turn 1 fal-ai/flux/schnell smoke test only;
        // it does not guarantee every future generation or unverified multi-turn flow.
        liveVerified: true,
      };
    },
  };
}
