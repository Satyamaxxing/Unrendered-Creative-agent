import { describe, expect, it } from "vitest";
import { AppAgentError } from "@/lib/agent/errors";
import {
  IdempotencyLedger,
  assertRecoveryStateAvailable,
  fingerprintPayload,
  namespaceProviderIdempotencyKey,
  validateClientIdempotencyKey,
} from "@/lib/security/idempotency";

describe("Idempotency isolation and payload mismatch protection", () => {
  it("namespaces provider keys by session and operation within fal limits", () => {
    const k1 = namespaceProviderIdempotencyKey({
      sessionId: "session_A",
      operation: "create",
      clientKey: "retry-1",
    });
    const k2 = namespaceProviderIdempotencyKey({
      sessionId: "session_B",
      operation: "create",
      clientKey: "retry-1",
    });
    const k3 = namespaceProviderIdempotencyKey({
      sessionId: "session_A",
      operation: "answer",
      clientKey: "retry-1",
    });

    expect(k1).not.toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k1.length).toBeLessThanOrEqual(200);
    expect(k1).not.toContain("session_A");
    expect(k1).toBe(
      namespaceProviderIdempotencyKey({
        sessionId: "session_A",
        operation: "create",
        clientKey: "retry-1",
      }),
    );
  });

  it("rejects blank, multiline, and oversized client keys", () => {
    expect(() => validateClientIdempotencyKey("")).toThrowError(AppAgentError);
    expect(() => validateClientIdempotencyKey("line1\nline2")).toThrowError(AppAgentError);
    expect(() => validateClientIdempotencyKey("a".repeat(101))).toThrowError(AppAgentError);
  });

  it("detects identical retries vs payload mismatch conflicts", () => {
    const ledger = new IdempotencyLedger({ maxEntries: 10, ttlMs: 10_000 });
    const h1 = fingerprintPayload({ prompt: "Blue mug", a: 1, b: 2 });
    const h1Reordered = fingerprintPayload({ b: 2, a: 1, prompt: "Blue mug" });
    const h2 = fingerprintPayload({ prompt: "Red mug", a: 1, b: 2 });

    expect(h1).toBe(h1Reordered);

    const first = ledger.begin("gs:create:1:k", h1);
    expect(first.outcome).toBe("new");

    ledger.markAccepted("gs:create:1:k", "resp_1", "conv_1");

    const retry = ledger.begin("gs:create:1:k", h1Reordered);
    expect(retry.outcome).toBe("existing");
    expect(retry.record.responseId).toBe("resp_1");

    expect(() => ledger.begin("gs:create:1:k", h2)).toThrowError(AppAgentError);
    try {
      ledger.begin("gs:create:1:k", h2);
    } catch (error) {
      expect((error as AppAgentError).code).toBe("IDEMPOTENCY_CONFLICT");
      expect((error as AppAgentError).httpStatus).toBe(409);
    }
  });

  it("fails safely when recovery state is missing after a server restart", () => {
    expect(() =>
      assertRecoveryStateAvailable({
        expectedStoreInstanceId: "store_old",
        currentStoreInstanceId: "store_new",
      }),
    ).toThrowError(AppAgentError);

    try {
      assertRecoveryStateAvailable({
        expectedStoreInstanceId: "store_old",
        currentStoreInstanceId: "store_new",
      });
    } catch (error) {
      expect((error as AppAgentError).code).toBe("RECOVERY_UNAVAILABLE");
      expect((error as AppAgentError).httpStatus).toBe(409);
      expect((error as AppAgentError).retryable).toBe(false);
    }
  });
});
