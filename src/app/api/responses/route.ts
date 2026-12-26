import type { NextRequest } from "next/server";
import { createOrRecoverResponse } from "@/lib/agent/lifecycle";
import { getAgentGateway } from "@/lib/agent/provider";
import {
  assertSameOrigin,
  errorToResponse,
  getExpectedStoreInstanceId,
  jsonNoStore,
  readBoundedJsonBody,
  requireSessionId,
} from "@/lib/http/request";
import { requireReviewerAuth } from "@/lib/security/auth";
import { checkNewGenerationLimitAsync } from "@/lib/security/rate-limit";
import { validateCreateResponseRequest } from "@/lib/security/validation";
import { resolveSharedStateStore } from "@/lib/storage/state-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    requireReviewerAuth(request);
    const sessionId = requireSessionId(request);
    const expectedStoreInstanceId = getExpectedStoreInstanceId(request);
    const stateStore = resolveSharedStateStore();
    const gateway = getAgentGateway(process.env, { mockKv: stateStore.mockKv });
    const body = await readBoundedJsonBody(request);
    const { command, idempotencyKey } = validateCreateResponseRequest(body, {
      allowMockScenario: gateway.mode === "mock",
    });

    const result = await createOrRecoverResponse(
      {
        sessionId,
        command,
        clientIdempotencyKey: idempotencyKey,
        expectedStoreInstanceId,
      },
      {
        gateway,
        store: stateStore.ownership,
        ledger: stateStore.idempotency,
        checkNewCreateRateLimit: () =>
          checkNewGenerationLimitAsync(sessionId, stateStore.rateLimits),
      },
    );

    const storeInstanceId = await stateStore.ownership.getInstanceId();
    return jsonNoStore(
      {
        response: result.response,
        replayed: result.replayed,
        storeInstanceId,
      },
      result.replayed ? 200 : 201,
    );
  } catch (error) {
    return errorToResponse(error, "POST /api/responses");
  }
}
