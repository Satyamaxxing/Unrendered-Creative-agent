import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { assertServerRuntime } from "../agent/config";
import { AppAgentError } from "../agent/errors";

export const SESSION_COOKIE_NAME = "gostudio_agent_sid";
const DEFAULT_MAX_SESSIONS = 500;
const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CONVERSATIONS_PER_SESSION = 100;
const MAX_RESPONSES_PER_SESSION = 500;
const MAX_ARTIFACTS_PER_SESSION = 1_000;

export interface SessionRecord {
  sessionId: string;
  createdAt: number;
  lastSeenAt: number;
  conversationIds: Set<string>;
  responseIds: Set<string>;
  artifactIds: Set<string>;
}

export interface SessionOwnershipStoreOptions {
  maxSessions?: number;
  ttlMs?: number;
  now?: () => number;
}

/**
 * Bounded in-memory ownership store for local single-process prototypes.
 * NOTE: Server restarts invalidate all in-memory ownership state. Callers must
 * fail safely (RECOVERY_UNAVAILABLE / 404) rather than re-submitting billable requests.
 */
export class SessionOwnershipStore {
  readonly isEphemeral = true;
  readonly instanceId: string;
  private readonly maxSessions: number;
  private readonly ttlMs: number;
  private readonly now: () => number;
  private readonly sessions = new Map<string, SessionRecord>();

  constructor(options: SessionOwnershipStoreOptions = {}) {
    this.instanceId = randomBytes(8).toString("hex");
    this.maxSessions = options.maxSessions ?? DEFAULT_MAX_SESSIONS;
    this.ttlMs = options.ttlMs ?? DEFAULT_SESSION_TTL_MS;
    this.now = options.now ?? (() => Date.now());
  }

  private pruneExpired(): void {
    const cutoff = this.now() - this.ttlMs;
    for (const [id, record] of this.sessions) {
      if (record.lastSeenAt < cutoff) {
        this.sessions.delete(id);
      }
    }
  }

  private ensureCapacity(): void {
    this.pruneExpired();
    while (this.sessions.size >= this.maxSessions) {
      const oldestKey = this.sessions.keys().next().value;
      if (oldestKey === undefined) break;
      this.sessions.delete(oldestKey);
    }
  }

  private getActiveRecord(sessionId: string): SessionRecord | undefined {
    const record = this.sessions.get(sessionId);
    if (!record) return undefined;
    if (record.lastSeenAt < this.now() - this.ttlMs) {
      this.sessions.delete(sessionId);
      return undefined;
    }
    record.lastSeenAt = this.now();
    // Refresh insertion order for simple LRU eviction.
    this.sessions.delete(sessionId);
    this.sessions.set(sessionId, record);
    return record;
  }

  getOrCreateSession(sessionId: string): SessionRecord {
    const existing = this.getActiveRecord(sessionId);
    if (existing) return existing;
    this.ensureCapacity();
    const now = this.now();
    const record: SessionRecord = {
      sessionId,
      createdAt: now,
      lastSeenAt: now,
      conversationIds: new Set(),
      responseIds: new Set(),
      artifactIds: new Set(),
    };
    this.sessions.set(sessionId, record);
    return record;
  }

  registerConversation(sessionId: string, conversationId: string): void {
    const record = this.getOrCreateSession(sessionId);
    if (
      !record.conversationIds.has(conversationId) &&
      record.conversationIds.size >= MAX_CONVERSATIONS_PER_SESSION
    ) {
      const oldest = record.conversationIds.values().next().value;
      if (oldest !== undefined) record.conversationIds.delete(oldest);
    }
    record.conversationIds.add(conversationId);
  }

  registerResponse(
    sessionId: string,
    responseId: string,
    conversationId?: string,
  ): void {
    const record = this.getOrCreateSession(sessionId);
    if (
      !record.responseIds.has(responseId) &&
      record.responseIds.size >= MAX_RESPONSES_PER_SESSION
    ) {
      const oldest = record.responseIds.values().next().value;
      if (oldest !== undefined) record.responseIds.delete(oldest);
    }
    record.responseIds.add(responseId);
    if (conversationId) {
      this.registerConversation(sessionId, conversationId);
    }
  }

  ownsConversation(sessionId: string, conversationId: string): boolean {
    return this.getActiveRecord(sessionId)?.conversationIds.has(conversationId) ?? false;
  }

  ownsResponse(sessionId: string, responseId: string): boolean {
    return this.getActiveRecord(sessionId)?.responseIds.has(responseId) ?? false;
  }

  registerArtifacts(sessionId: string, artifactIds: string[]): void {
    if (artifactIds.length === 0) return;
    const record = this.getOrCreateSession(sessionId);
    for (const artifactId of artifactIds) {
      if (!artifactId) continue;
      if (
        !record.artifactIds.has(artifactId) &&
        record.artifactIds.size >= MAX_ARTIFACTS_PER_SESSION
      ) {
        const oldest = record.artifactIds.values().next().value;
        if (oldest !== undefined) record.artifactIds.delete(oldest);
      }
      record.artifactIds.add(artifactId);
    }
  }

  ownsArtifact(sessionId: string, artifactId: string): boolean {
    return this.getActiveRecord(sessionId)?.artifactIds.has(artifactId) ?? false;
  }

  listConversations(sessionId: string): string[] {
    const record = this.getActiveRecord(sessionId);
    return record ? Array.from(record.conversationIds) : [];
  }

  get size(): number {
    this.pruneExpired();
    return this.sessions.size;
  }
}

export function generateSessionId(): string {
  return randomBytes(16).toString("base64url");
}

function signSessionId(sessionId: string, secret: string): string {
  return createHmac("sha256", secret).update(sessionId).digest("base64url");
}

export function createSessionToken(sessionId: string, secret: string): string {
  if (!sessionId || !secret) {
    throw new Error("Both sessionId and secret are required to sign a session token.");
  }
  return `${sessionId}.${signSessionId(sessionId, secret)}`;
}

export function verifySessionToken(
  token: string | undefined,
  secret: string,
): string | null {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [sessionId, providedSig] = parts;
  if (!sessionId || !providedSig || !/^[A-Za-z0-9_-]+$/.test(sessionId)) {
    return null;
  }
  const expectedSig = signSessionId(sessionId, secret);
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length) return null;
  return timingSafeEqual(a, b) ? sessionId : null;
}

const globalForSession = globalThis as unknown as {
  __gostudioSessionSecret?: string;
  __gostudioWarnedEphemeralSecret?: boolean;
  __gostudioOwnershipStore?: SessionOwnershipStore;
};

/**
 * Lazily resolves SESSION_SECRET so production builds do not crash at import time.
 * Production runtime requires SESSION_SECRET (>= 32 chars).
 */
export function resolveSessionSecret(
  env: Record<string, string | undefined> = process.env,
): string {
  assertServerRuntime("src/lib/security/session.ts");
  const configured = env.SESSION_SECRET?.trim();
  if (configured) {
    if (configured.length < 32 && env.NODE_ENV === "production") {
      throw new AppAgentError({
        code: "MISSING_SESSION_SECRET",
        httpStatus: 500,
        retryable: false,
        userMessage: "SESSION_SECRET must be at least 32 characters in production.",
      });
    }
    return configured;
  }
  if (env.NODE_ENV === "production") {
    throw new AppAgentError({
      code: "MISSING_SESSION_SECRET",
      httpStatus: 500,
      retryable: false,
      userMessage: "SESSION_SECRET is required when running in production.",
    });
  }
  if (!globalForSession.__gostudioSessionSecret) {
    globalForSession.__gostudioSessionSecret = randomBytes(32).toString("base64url");
    if (!globalForSession.__gostudioWarnedEphemeralSecret) {
      globalForSession.__gostudioWarnedEphemeralSecret = true;
      console.warn(
        "[session] SESSION_SECRET is unset; using an ephemeral dev secret (sessions reset on server restart).",
      );
    }
  }
  return globalForSession.__gostudioSessionSecret;
}

export function getSessionOwnershipStore(): SessionOwnershipStore {
  assertServerRuntime("src/lib/security/session.ts");
  if (!globalForSession.__gostudioOwnershipStore) {
    globalForSession.__gostudioOwnershipStore = new SessionOwnershipStore();
  }
  return globalForSession.__gostudioOwnershipStore;
}
