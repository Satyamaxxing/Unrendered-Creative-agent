import type { NextRequest } from "next/server";
import { getAgentGateway } from "@/lib/agent/provider";
import {
  assertSameOrigin,
  errorToResponse,
  jsonNoStore,
  resolveOrCreateSession,
} from "@/lib/http/request";
import { requireReviewerAuth } from "@/lib/security/auth";
import { getSessionOwnershipStore } from "@/lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    requireReviewerAuth(request);
    const gateway = getAgentGateway();
    const health = gateway.getHealth();
    const store = getSessionOwnershipStore();
    const session = resolveOrCreateSession(request);
    store.getOrCreateSession(session.sessionId);

    const response = jsonNoStore(
      {
        session: {
          initialized: true,
          recovered: session.recovered,
          storeInstanceId: store.instanceId,
        },
        mode: health.mode,
        sdkVersion: health.sdkVersion,
        credentialsConfigured: health.credentialsConfigured,
        liveVerified: health.liveVerified,
      },
      session.recovered ? 200 : 201,
    );
    session.setCookie(response);
    return response;
  } catch (error) {
    return errorToResponse(error, "POST /api/session");
  }
}
