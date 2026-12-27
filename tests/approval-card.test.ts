import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ApprovalCard } from "@/components/interaction-cards";
import type { InputRequestDto } from "@/lib/agent/dto";
import type { ResolvedApprovalOperation } from "@/lib/client/studio-logic";

const request: Extract<InputRequestDto, { kind: "approval" }> = {
  id: "inp_1",
  kind: "approval",
  status: "pending",
  prompt: "Generate one square mug photo.",
  expiresAt: null,
  target: { itemId: "op_1", revision: 1 },
  acceptedAnswers: ["approve", "reject"],
};

const resolvedOperation: ResolvedApprovalOperation = {
  operation: {
    id: "op_1",
    kind: "generation",
    name: "fal-ai/flux/schnell",
    status: "queued",
    artifactIds: [],
    error: null,
    progress: null,
  },
  modelName: "fal-ai/flux/schnell",
  isPermitted: true,
};

describe("ApprovalCard cost estimate display", () => {
  it("displays SDK-reported estimated cost in live mode", () => {
    const html = renderToStaticMarkup(
      createElement(ApprovalCard, {
        request,
        mode: "live",
        resolvedOperation,
        usageCost: {
          currency: "USD",
          estimated: 0.04888091,
          reserved: null,
          settled: null,
        },
        isSubmitting: false,
        onSubmitAnswer: vi.fn(),
      }),
    );

    expect(html).toContain("Estimated cost");
    expect(html).toContain("$0.0489 USD");
  });

  it("omits cost row when no estimate or reservation is provided", () => {
    const html = renderToStaticMarkup(
      createElement(ApprovalCard, {
        request,
        mode: "live",
        resolvedOperation,
        usageCost: null,
        isSubmitting: false,
        onSubmitAnswer: vi.fn(),
      }),
    );

    expect(html).not.toContain("Estimated cost");
    expect(html).not.toContain("Reserved cost");
  });

  it("blocks approval when a live model is outside the permitted allowlist", () => {
    const html = renderToStaticMarkup(
      createElement(ApprovalCard, {
        request,
        mode: "live",
        resolvedOperation: {
          ...resolvedOperation,
          modelName: "unlisted/video-model",
          isPermitted: false,
        },
        usageCost: {
          currency: "USD",
          estimated: 0.25,
          reserved: null,
          settled: null,
        },
        isSubmitting: false,
        onSubmitAnswer: vi.fn(),
      }),
    );

    expect(html).toContain("Blocked");
    expect(html).toContain("Decline");
    expect(html).toMatch(/disabled=""[^>]*>Approve &amp; generate/);
  });
});
