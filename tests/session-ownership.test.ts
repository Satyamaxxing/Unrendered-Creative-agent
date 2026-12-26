import { describe, expect, it } from "vitest";
import {
  SessionOwnershipStore,
  createSessionToken,
  resolveSessionSecret,
  verifySessionToken,
} from "@/lib/security/session";
import { AppAgentError } from "@/lib/agent/errors";

describe("Session signing and ownership isolation", () => {
  it("signs and verifies session tokens while rejecting tampered tokens", () => {
    const secret = "a-very-long-test-session-secret-key-0123456789";
    const token = createSessionToken("sess_abc123", secret);
    expect(verifySessionToken(token, secret)).toBe("sess_abc123");
    expect(verifySessionToken(`${token}x`, secret)).toBeNull();
    expect(verifySessionToken("sess_other.bad", secret)).toBeNull();
    expect(verifySessionToken(token, "wrong-secret")).toBeNull();
  });

  it("isolates conversations and responses between sessions", () => {
    const store = new SessionOwnershipStore({ maxSessions: 2, ttlMs: 1_000 });
    store.registerResponse("s1", "resp_1", "conv_1");
    store.registerResponse("s2", "resp_2", "conv_2");

    expect(store.ownsResponse("s1", "resp_1")).toBe(true);
    expect(store.ownsConversation("s1", "conv_1")).toBe(true);
    expect(store.ownsResponse("s1", "resp_2")).toBe(false);
    expect(store.ownsConversation("s2", "conv_1")).toBe(false);
  });

  it("enforces bounded capacity and TTL expiration", () => {
    let now = 0;
    const store = new SessionOwnershipStore({ maxSessions: 2, ttlMs: 500, now: () => now });
    store.registerResponse("s1", "r1", "c1");
    now = 100;
    store.registerResponse("s2", "r2", "c2");
    now = 200;
    // Touch s1 so s2 becomes LRU oldest
    expect(store.ownsResponse("s1", "r1")).toBe(true);
    store.registerResponse("s3", "r3", "c3");

    expect(store.size).toBe(2);
    expect(store.ownsResponse("s2", "r2")).toBe(false);
    expect(store.ownsResponse("s1", "r1")).toBe(true);

    now = 1_000;
    expect(store.ownsResponse("s1", "r1")).toBe(false);
    expect(store.size).toBe(0);
  });

  it("requires SESSION_SECRET (>=32 chars) in production", () => {
    expect(() =>
      resolveSessionSecret({ NODE_ENV: "production" }),
    ).toThrowError(AppAgentError);
    expect(() =>
      resolveSessionSecret({ NODE_ENV: "production", SESSION_SECRET: "short" }),
    ).toThrowError(AppAgentError);
    const valid = "x".repeat(32);
    expect(
      resolveSessionSecret({ NODE_ENV: "production", SESSION_SECRET: valid }),
    ).toBe(valid);
  });
});
