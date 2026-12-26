import type { NextRequest } from "next/server";
import {
  assertSameOrigin,
  errorToResponse,
  isHttpsRequest,
  jsonNoStore,
} from "@/lib/http/request";
import { clearReviewerAndSessionCookies } from "@/lib/security/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const response = jsonNoStore({ authenticated: false }, 200);
    clearReviewerAndSessionCookies(response, isHttpsRequest(request));
    return response;
  } catch (error) {
    return errorToResponse(error, "POST /api/auth/logout");
  }
}
