import type { NextRequest } from "next/server";
import { getAgentGateway } from "@/lib/agent/provider";
import {
  assertSameOrigin,
  errorToResponse,
  jsonNoStore,
  resolveOrCreateSession,
} from "@/lib/http/request";
import { requireReviewerAuth } from "@/lib/security/auth";
import { resolveSharedStateStore } from "@/lib/storage/state-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    requireReviewerAuth(request);
    const stateStore = resolveSharedStateStore();
    const gateway = getAgentGateway(process.env, { mockKv: stateStore.mockKv });
    const health = gateway.getHealth();
    const session = resolveOrCreateSession(request);
    await stateStore.ownership.touchSession(session.sessionId);
    const storeInstanceId = await stateStore.ownership.getInstanceId();

    const response = jsonNoStore(
      {
        session: {
          initialized: true,
          recovered: session.recovered,
          storeInstanceId,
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
