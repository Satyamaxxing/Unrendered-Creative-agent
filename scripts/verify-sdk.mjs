import { createFalClient, AgentRequestError, AgentProtocolError, isAgentStopped, isAgentTerminal } from "@fal-ai/client";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(
  readFileSync(new URL("../node_modules/@fal-ai/client/package.json", import.meta.url), "utf8"),
);

// Local runtime inspection only — makes ZERO network calls.
const client = createFalClient({ credentials: "offline-inspection:not-a-real-key" });
const agent = client.agent;

const checks = {
  packageVersion: pkg.version,
  nodeVersion: process.version,
  hasAgent: Boolean(agent),
  hasRun: typeof agent?.run === "function",
  hasStream: typeof agent?.stream === "function",
  hasResponsesCreate: typeof agent?.responses?.create === "function",
  hasResponsesRetrieve: typeof agent?.responses?.retrieve === "function",
  hasResponsesWait: typeof agent?.responses?.wait === "function",
  hasResponsesStream: typeof agent?.responses?.stream === "function",
  hasResponsesAnswer: typeof agent?.responses?.answer === "function",
  hasResponsesCancel: typeof agent?.responses?.cancel === "function",
  hasResponsesSelectFinalArtifacts: typeof agent?.responses?.selectFinalArtifacts === "function",
  hasConversationsCreate: typeof agent?.conversations?.create === "function",
  hasConversationsList: typeof agent?.conversations?.list === "function",
  hasConversationsRetrieve: typeof agent?.conversations?.retrieve === "function",
  hasConversationsGenerationSummary: typeof agent?.conversations?.generationSummary === "function",
  hasArtifactsRetrieve: typeof agent?.artifacts?.retrieve === "function",
  hasModelsListAgentModels: typeof agent?.models?.listAgentModels === "function",
  hasIsAgentStopped: typeof isAgentStopped === "function",
  hasIsAgentTerminal: typeof isAgentTerminal === "function",
  hasAgentRequestError: typeof AgentRequestError === "function",
  hasAgentProtocolError: typeof AgentProtocolError === "function",
};

console.log(JSON.stringify(checks, null, 2));

const failed = Object.entries(checks).filter(([, value]) => value === false);
if (checks.packageVersion !== "1.11.0-alpha.4") {
  console.error(`Expected @fal-ai/client@1.11.0-alpha.4, got ${checks.packageVersion}`);
  process.exit(1);
}
if (failed.length > 0) {
  console.error(`Missing expected SDK exports: ${failed.map(([k]) => k).join(", ")}`);
  process.exit(1);
}
