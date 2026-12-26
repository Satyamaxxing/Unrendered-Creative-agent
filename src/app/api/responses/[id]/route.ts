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
import { validateOpaqueId } from "@/lib/security/validation";
import { resolveSharedStateStore } from "@/lib/storage/state-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
    const stateStore = resolveSharedStateStore();
    const gateway = getAgentGateway(process.env, { mockKv: stateStore.mockKv });

    const response = await retrieveOwnedResponse(
      {
        sessionId,
        responseId,
        expectedStoreInstanceId,
      },
      { gateway, store: stateStore.ownership },
    );

    const storeInstanceId = await stateStore.ownership.getInstanceId();
    return jsonNoStore(
      {
        response,
        storeInstanceId,
      },
      200,
    );
  } catch (error) {
    return errorToResponse(error, "GET /api/responses/[id]");
  }
}
