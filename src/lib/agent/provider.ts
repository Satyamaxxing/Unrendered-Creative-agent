import type { MockKvAdapter } from "../storage/state-store";
import { assertServerRuntime, resolveAgentConfig } from "./config";
import { createFalAgentGateway } from "./fal-gateway";
import { createMockAgentGateway } from "./mock-gateway";
import type { AgentGateway } from "./types";

const globalForGateway = globalThis as unknown as {
  __gostudioMockGateway?: AgentGateway;
  __gostudioSharedMockGateway?: { kv: MockKvAdapter; gateway: AgentGateway };
};

/**
 * Selects the server-side AgentGateway based on FAL_AGENT_MODE.
 * Defaults to mock mode without touching credentials or @fal-ai/client runtime requests.
 * Live mode requires explicit FAL_AGENT_MODE=live and valid server credentials.
 */
export function getAgentGateway(
  env: Record<string, string | undefined> = process.env,
  options?: { mockKv?: MockKvAdapter | null },
): AgentGateway {
  assertServerRuntime("src/lib/agent/provider.ts");
  const config = resolveAgentConfig(env);

  if (config.mode === "mock") {
    if (options?.mockKv) {
      if (globalForGateway.__gostudioSharedMockGateway?.kv !== options.mockKv) {
        globalForGateway.__gostudioSharedMockGateway = {
          kv: options.mockKv,
          gateway: createMockAgentGateway({ kv: options.mockKv }),
        };
      }
      return globalForGateway.__gostudioSharedMockGateway.gateway;
    }
    if (!globalForGateway.__gostudioMockGateway) {
      globalForGateway.__gostudioMockGateway = createMockAgentGateway();
    }
    return globalForGateway.__gostudioMockGateway;
  }

  return createFalAgentGateway({ config });
}

export function resetMockGatewayForTests(): void {
  globalForGateway.__gostudioMockGateway = undefined;
  globalForGateway.__gostudioSharedMockGateway = undefined;
}
