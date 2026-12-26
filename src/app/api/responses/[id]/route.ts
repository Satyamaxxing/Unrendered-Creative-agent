import type { NextRequest } from "next/server";
import { retrieveOwnedResponse } from "@/lib/agent/lifecycle";
import { getAgentGateway } from "@/lib/agent/provider";
import {
  errorToResponse,
  getExpectedStoreInstanceId,
  jsonNoStore,
  requireSessionId,
} from "@/lib/http/request";
import { requireReviewerAuth } from "@/lib/security/auth";
import { getSessionOwnershipStore } from "@/lib/security/session";
import { validateOpaqueId } from "@/lib/security/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    requireReviewerAuth(request);
    const sessionId = requireSessionId(request);
    const expectedStoreInstanceId = getExpectedStoreInstanceId(request);
    const { id } = await context.params;
    const responseId = validateOpaqueId(id, "responseId");
    const gateway = getAgentGateway();
    const store = getSessionOwnershipStore();

    const response = await retrieveOwnedResponse(
      {
        sessionId,
        responseId,
        expectedStoreInstanceId,
      },
      { gateway, store },
    );

    return jsonNoStore(
      {
        response,
        storeInstanceId: store.instanceId,
      },
      200,
    );
  } catch (error) {
    return errorToResponse(error, "GET /api/responses/[id]");
  }
}
