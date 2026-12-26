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
import {
  validateAnswerRequest,
  validateOpaqueId,
} from "@/lib/security/validation";
import { resolveSharedStateStore } from "@/lib/storage/state-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
    const stateStore = resolveSharedStateStore();
    const gateway = getAgentGateway(process.env, { mockKv: stateStore.mockKv });
    const body = await readBoundedJsonBody(request);
    const { command, idempotencyKey } = validateAnswerRequest(body);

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
        store: stateStore.ownership,
        ledger: stateStore.idempotency,
      },
    );

    const storeInstanceId = await stateStore.ownership.getInstanceId();
    return jsonNoStore(
      {
        response: result.response,
        replayed: result.replayed,
        storeInstanceId,
      },
      200,
    );
  } catch (error) {
    return errorToResponse(error, "POST /api/responses/[id]/answer");
  }
}
