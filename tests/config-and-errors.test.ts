import { describe, expect, it } from "vitest";
import { AgentProtocolError, AgentRequestError } from "@fal-ai/client";
import {
  DEFAULT_PREFERRED_IMAGE_MODEL,
  resolveAgentConfig,
  resolvePreferredImageModel,
} from "@/lib/agent/config";
import {
  AppAgentError,
  classifyExecutionFailure,
  normalizeAgentError,
  redactSecrets,
} from "@/lib/agent/errors";

describe("Config resolution and missing live credentials", () => {
  it("defaults to mock mode when FAL_AGENT_MODE is unset", () => {
    const config = resolveAgentConfig({});
    expect(config.mode).toBe("mock");
    expect(config.credentialsConfigured).toBe(false);
  });

  it("fails closed when FAL_AGENT_MODE has an unexpected value", () => {
    expect(() => resolveAgentConfig({ FAL_AGENT_MODE: "staging" })).toThrowError(
      AppAgentError,
    );
    try {
      resolveAgentConfig({ FAL_AGENT_MODE: "staging" });
    } catch (error) {
      expect((error as AppAgentError).code).toBe("INVALID_CONFIG");
    }
  });

  it("fails closed with MISSING_CREDENTIALS when live mode lacks FAL_KEY", () => {
    expect(() => resolveAgentConfig({ FAL_AGENT_MODE: "live" })).toThrowError(
      AppAgentError,
    );
    try {
      resolveAgentConfig({ FAL_AGENT_MODE: "live" });
    } catch (error) {
      expect((error as AppAgentError).code).toBe("MISSING_CREDENTIALS");
      expect((error as AppAgentError).httpStatus).toBe(503);
      expect((error as AppAgentError).retryable).toBe(false);
    }
  });

  it("accepts FAL_KEY or FAL_KEY_ID+FAL_KEY_SECRET pair in live mode", () => {
    expect(
      resolveAgentConfig({ FAL_AGENT_MODE: "live", FAL_KEY: "abc:xyz" }),
    ).toMatchObject({ mode: "live", credentials: "abc:xyz", credentialsConfigured: true });

    expect(
      resolveAgentConfig({
        FAL_AGENT_MODE: "live",
        FAL_KEY_ID: "id1",
        FAL_KEY_SECRET: "sec2",
      }),
    ).toMatchObject({ mode: "live", credentials: "id1:sec2", credentialsConfigured: true });
  });

  it("rejects non-integer timeouts and clamps valid values", () => {
    expect(() =>
      resolveAgentConfig({ FAL_AGENT_TIMEOUT_MS: "fast" }),
    ).toThrowError(AppAgentError);
    expect(resolveAgentConfig({ FAL_AGENT_TIMEOUT_MS: "10" }).timeoutMs).toBe(1000);
    expect(resolveAgentConfig({ FAL_AGENT_TIMEOUT_MS: "999999" }).timeoutMs).toBe(120000);
  });

  it("validates preferred text-to-image model and enforces reviewBeforeGenerating in live mode", () => {
    expect(resolvePreferredImageModel({})).toBe(DEFAULT_PREFERRED_IMAGE_MODEL);
    expect(
      resolvePreferredImageModel({
        FAL_AGENT_PREFERRED_IMAGE_MODEL: "google/nano-banana-2.1",
      }),
    ).toBe("google/nano-banana-2.1");

    expect(() =>
      resolvePreferredImageModel({
        FAL_AGENT_PREFERRED_IMAGE_MODEL: "fal-ai/kling-video/v2",
      }),
    ).toThrowError(AppAgentError);

    const liveConfig = resolveAgentConfig({
      FAL_AGENT_MODE: "live",
      FAL_KEY: "abc:xyz",
    });
    expect(liveConfig.preferredImageModel).toBe("fal-ai/flux/schnell");
    expect(liveConfig.enforceReviewBeforeGenerating).toBe(true);
    expect(resolveAgentConfig({}).enforceReviewBeforeGenerating).toBe(false);
  });
});

describe("Error normalization and secret redaction", () => {
  it("redacts key headers and env secrets", () => {
    expect(redactSecrets("Auth failed: Key myid:mysecret FAL_KEY=abc Bearer tok")).toBe(
      "Auth failed: Key [REDACTED] FAL_KEY=[REDACTED] Bearer [REDACTED]",
    );
  });

  it("maps HTTP statuses, protocol errors, timeouts, and credit errors safely", () => {
    const authErr = normalizeAgentError(
      new AgentRequestError(Object.assign(new Error("Key id:sec denied"), { status: 401 })),
      { method: "responses.create" },
    );
    expect(authErr.code).toBe("AUTH_ERROR");
    expect(authErr.httpStatus).toBe(401);
    expect(authErr.userMessage).not.toContain("id:sec");

    const creditErr = normalizeAgentError(
      new AgentRequestError(
        Object.assign(new Error("Insufficient credits to run model"), { status: 403 }),
      ),
      { method: "responses.create" },
    );
    expect(creditErr.code).toBe("INSUFFICIENT_CREDITS");
    expect(creditErr.httpStatus).toBe(402);

    const idemErr = normalizeAgentError(
      new AgentRequestError(
        Object.assign(new Error("Idempotency key conflict"), { status: 409 }),
      ),
      { method: "responses.create" },
    );
    expect(idemErr.code).toBe("IDEMPOTENCY_CONFLICT");

    const rateErr = normalizeAgentError(
      new AgentRequestError(Object.assign(new Error("Too many"), { status: 429 })),
      { method: "responses.retrieve", isReadOnly: true },
    );
    expect(rateErr.code).toBe("RATE_LIMITED");
    expect(rateErr.retryable).toBe(true);

    const protoErr = normalizeAgentError(
      new AgentRequestError(new AgentProtocolError("bad envelope")),
      { method: "responses.retrieve", isReadOnly: true },
    );
    expect(protoErr.code).toBe("PROTOCOL_ERROR");
    expect(protoErr.retryable).toBe(true);

    const timeoutErr = normalizeAgentError(
      new AgentRequestError(new DOMException("timed out", "TimeoutError")),
      { method: "responses.create" },
    );
    expect(timeoutErr.code).toBe("TIMEOUT");
    expect(timeoutErr.httpStatus).toBe(504);

    expect(
      classifyExecutionFailure({
        code: "insufficient_balance",
        message: "Account balance too low",
      })?.code,
    ).toBe("INSUFFICIENT_CREDITS");
  });
});
