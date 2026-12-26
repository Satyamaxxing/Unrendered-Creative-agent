import { assertServerRuntime, resolveAgentConfig } from "./config";
import { createFalAgentGateway } from "./fal-gateway";
import { createMockAgentGateway } from "./mock-gateway";
import type { AgentGateway } from "./types";

const globalForGateway = globalThis as unknown as {
  __gostudioMockGateway?: AgentGateway;
};

/**
 * Selects the server-side AgentGateway based on FAL_AGENT_MODE.
 * Defaults to mock mode without touching credentials or @fal-ai/client runtime requests.
 * Live mode requires explicit FAL_AGENT_MODE=live and valid server credentials.
 */
export function getAgentGateway(
  env: Record<string, string | undefined> = process.env,
): AgentGateway {
  assertServerRuntime("src/lib/agent/provider.ts");
  const config = resolveAgentConfig(env);

  if (config.mode === "mock") {
    if (!globalForGateway.__gostudioMockGateway) {
      globalForGateway.__gostudioMockGateway = createMockAgentGateway();
    }
    return globalForGateway.__gostudioMockGateway;
  }

  return createFalAgentGateway({ config });
}

export function resetMockGatewayForTests(): void {
  globalForGateway.__gostudioMockGateway = undefined;
}
