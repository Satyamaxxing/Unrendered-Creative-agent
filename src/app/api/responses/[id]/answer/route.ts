import type { NextRequest } from "next/server";
import { submitOwnedAnswer } from "@/lib/agent/lifecycle";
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
import { getIdempotencyLedger } from "@/lib/security/idempotency";
import { getSessionOwnershipStore } from "@/lib/security/session";
import {
  validateAnswerRequest,
  validateOpaqueId,
} from "@/lib/security/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    requireReviewerAuth(request);
    const sessionId = requireSessionId(request);
    const expectedStoreInstanceId = getExpectedStoreInstanceId(request);
    const { id } = await context.params;
    const responseId = validateOpaqueId(id, "responseId");
    const gateway = getAgentGateway();
    const body = await readBoundedJsonBody(request);
    const { command, idempotencyKey } = validateAnswerRequest(body);
    const store = getSessionOwnershipStore();

    const result = await submitOwnedAnswer(
      {
        sessionId,
        responseId,
        command,
        clientIdempotencyKey: idempotencyKey,
        expectedStoreInstanceId,
      },
      {
        gateway,
        store,
        ledger: getIdempotencyLedger(),
      },
    );

    return jsonNoStore(
      {
        response: result.response,
        replayed: result.replayed,
        storeInstanceId: store.instanceId,
      },
      200,
    );
  } catch (error) {
    return errorToResponse(error, "POST /api/responses/[id]/answer");
  }
}
