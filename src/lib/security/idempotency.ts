import { createHash } from "node:crypto";
import { assertServerRuntime } from "../agent/config";
import { AppAgentError } from "../agent/errors";

export type IdempotentOperation = "create" | "answer";

const MAX_CLIENT_KEY_LENGTH = 100;
const MAX_PROVIDER_KEY_LENGTH = 200;
const DEFAULT_MAX_ENTRIES = 1_000;
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

export function validateClientIdempotencyKey(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new AppAgentError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      retryable: false,
      userMessage: "idempotencyKey must be a string.",
    });
  }
  const trimmed = raw.trim();
  if (!trimmed || /[\r\n\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new AppAgentError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      retryable: false,
      userMessage: "idempotencyKey must be a nonempty single-line string.",
    });
  }
  if (trimmed.length > MAX_CLIENT_KEY_LENGTH) {
    throw new AppAgentError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      retryable: false,
      userMessage: `idempotencyKey must be at most ${MAX_CLIENT_KEY_LENGTH} characters.`,
    });
  }
  return trimmed;
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * Namespaces a client idempotency key by local session and operation type
 * so distinct sessions (or create vs answer) can never collide at the provider.
 * Always ASCII, single-line, fixed 60 chars (well below fal's 200-char limit).
 */
export function namespaceProviderIdempotencyKey(params: {
  sessionId: string;
  operation: IdempotentOperation;
  clientKey: string;
}): string {
  const safeClientKey = validateClientIdempotencyKey(params.clientKey);
  if (!params.sessionId.trim()) {
    throw new Error("sessionId is required to namespace provider idempotency keys.");
  }
  const sessionDigest = sha256Hex(params.sessionId).slice(0, 16);
  const keyDigest = sha256Hex(safeClientKey).slice(0, 32);
  const namespaced = `gs:${params.operation}:${sessionDigest}:${keyDigest}`;
  if (namespaced.length > MAX_PROVIDER_KEY_LENGTH) {
    throw new Error("Namespaced provider idempotency key exceeded fal limit.");
  }
  return namespaced;
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return Object.fromEntries(entries.map(([k, v]) => [k, canonicalize(v)]));
  }
  return value;
}

export function fingerprintPayload(payload: unknown): string {
  return sha256Hex(JSON.stringify(canonicalize(payload)));
}

export interface IdempotencyRecord {
  providerKey: string;
  payloadHash: string;
  status: "in_flight" | "accepted" | "uncertain";
  responseId?: string;
  conversationId?: string;
  createdAt: number;
  updatedAt: number;
}

export type IdempotencyBeginResult =
  | { outcome: "new"; record: IdempotencyRecord }
  | { outcome: "existing"; record: IdempotencyRecord };

/**
 * Bounded in-memory idempotency ledger keyed by namespaced provider key.
 * Rejects key reuse with a mismatched payload (409).
 */
export class IdempotencyLedger {
  readonly isEphemeral = true;
  private readonly maxEntries: number;
  private readonly ttlMs: number;
  private readonly now: () => number;
  private readonly entries = new Map<string, IdempotencyRecord>();

  constructor(options: { maxEntries?: number; ttlMs?: number; now?: () => number } = {}) {
    this.maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
    this.now = options.now ?? (() => Date.now());
  }

  private pruneExpired(): void {
    const cutoff = this.now() - this.ttlMs;
    for (const [key, record] of this.entries) {
      if (record.updatedAt < cutoff) {
        this.entries.delete(key);
      }
    }
  }

  begin(providerKey: string, payloadHash: string): IdempotencyBeginResult {
    this.pruneExpired();
    const existing = this.entries.get(providerKey);
    if (existing) {
      if (existing.payloadHash !== payloadHash) {
        throw new AppAgentError({
          code: "IDEMPOTENCY_CONFLICT",
          httpStatus: 409,
          retryable: false,
          userMessage:
            "This idempotency key was already used with different request inputs. Check prior task status before starting a new request.",
          diagnostic: {
            idempotencyKey: providerKey,
            ...(existing.responseId ? { responseId: existing.responseId } : {}),
          },
        });
      }
      return { outcome: "existing", record: { ...existing } };
    }

    while (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }

    const now = this.now();
    const record: IdempotencyRecord = {
      providerKey,
      payloadHash,
      status: "in_flight",
      createdAt: now,
      updatedAt: now,
    };
    this.entries.set(providerKey, record);
    return { outcome: "new", record: { ...record } };
  }

  markAccepted(
    providerKey: string,
    responseId: string,
    conversationId?: string,
  ): void {
    const record = this.entries.get(providerKey);
    if (!record) return;
    record.status = "accepted";
    record.responseId = responseId;
    if (conversationId) record.conversationId = conversationId;
    record.updatedAt = this.now();
  }

  markUncertain(providerKey: string): void {
    const record = this.entries.get(providerKey);
    if (!record) return;
    record.status = "uncertain";
    record.updatedAt = this.now();
  }

  /** Clears a reservation ONLY after a definitive non-billable pre-acceptance rejection. */
  releaseRejected(providerKey: string): void {
    const record = this.entries.get(providerKey);
    if (!record || record.status !== "in_flight") return;
    this.entries.delete(providerKey);
  }

  get(providerKey: string): IdempotencyRecord | undefined {
    this.pruneExpired();
    const record = this.entries.get(providerKey);
    return record ? { ...record } : undefined;
  }

  get size(): number {
    this.pruneExpired();
    return this.entries.size;
  }
}

/**
 * Enforces safe failure when a client tries to recover state from before a server restart.
 * Never automatically triggers a fresh (potentially billable) generation.
 */
export function assertRecoveryStateAvailable(params: {
  expectedStoreInstanceId?: string;
  currentStoreInstanceId: string;
}): void {
  if (
    params.expectedStoreInstanceId &&
    params.expectedStoreInstanceId !== params.currentStoreInstanceId
  ) {
    throw new AppAgentError({
      code: "RECOVERY_UNAVAILABLE",
      httpStatus: 409,
      retryable: false,
      userMessage:
        "Session storage was reset or restarted and recovery state is no longer available. Check your fal dashboard if in live mode before starting a new generation.",
    });
  }
}

const globalForLedger = globalThis as unknown as {
  __gostudioIdempotencyLedger?: IdempotencyLedger;
};

export function getIdempotencyLedger(): IdempotencyLedger {
  assertServerRuntime("src/lib/security/idempotency.ts");
  if (!globalForLedger.__gostudioIdempotencyLedger) {
    globalForLedger.__gostudioIdempotencyLedger = new IdempotencyLedger();
  }
  return globalForLedger.__gostudioIdempotencyLedger;
}
