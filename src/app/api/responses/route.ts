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
import { getIdempotencyLedger } from "@/lib/security/idempotency";
import { getSessionOwnershipStore } from "@/lib/security/session";
import { validateCreateResponseRequest } from "@/lib/security/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const sessionId = requireSessionId(request);
    const expectedStoreInstanceId = getExpectedStoreInstanceId(request);
    const gateway = getAgentGateway();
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
        store: getSessionOwnershipStore(),
        ledger: getIdempotencyLedger(),
      },
    );

    return jsonNoStore(
      {
        response: result.response,
        replayed: result.replayed,
        storeInstanceId: getSessionOwnershipStore().instanceId,
      },
      result.replayed ? 200 : 201,
    );
  } catch (error) {
    return errorToResponse(error, "POST /api/responses");
  }
}
