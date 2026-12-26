import { describe, expect, it } from "vitest";
import type { AgentResponse } from "@fal-ai/client";
import { sanitizeMediaUrl, toResponseDto } from "@/lib/agent/dto";
import { buildMockResponseView } from "@/lib/agent/mock-gateway";

describe("DTO serialization and non-enumerable SDK getters", () => {
  it("explicitly serializes derived getters dropped by JSON.stringify(view)", () => {
    const raw: AgentResponse = {
      id: "resp_1",
      status: "in_progress",
      error: null,
      usage: {
        input_tokens: 100,
        output_tokens: 50,
        cost: { currency: "USD", estimated: 0.01, reserved: null, settled: null },
      },
      output: [
        {
          id: "msg_1",
          type: "message",
          role: "assistant",
          status: "completed",
          content: [
            { type: "output_text", text: "Drafting ", annotations: [] },
            { type: "output_text", text: "product shot.", annotations: [] },
            {
              type: "fal.block",
              id: "blk_1",
              kind: "unknown_future_block",
              revision: 1,
              fallback_text: "Fallback block text",
              data: {},
            },
          ],
        },
        {
          id: "art_1",
          type: "fal.artifact",
          kind: "media",
          media_type: "image",
          revision: 1,
          produced_by: "op_1",
          files: [
            {
              role: "primary",
              url: "https://cdn.example.com/mug.png",
              mime_type: "image/png",
              url_expires_at: "2027-01-01T00:00:00.000Z",
            },
            {
              role: "unsafe",
              url: "javascript:alert(1)",
              mime_type: "text/html",
              url_expires_at: null,
            },
          ],
        },
        {
          id: "inp_1",
          type: "fal.input_request",
          status: "pending",
          kind: "approval",
          prompt: "Approve generation?",
          target: { item_id: "plan_1", revision: 1 },
          accepted_answers: ["approve", "reject"],
        },
      ],
      fal: {
        conversation_id: "conv_1",
        phase: "waiting_for_input",
        sequence_number: 4,
        pending_input_ids: ["inp_1"],
        final_artifact_ids: ["art_1"],
        model_usage: {
          scope: "conversation_model",
          input_tokens: 100,
        },
        pending_submission: {
          input_request_id: "inp_1",
          action: "retry_input",
          error: { code: "resume_err", message: "Key secret123 failed" },
        },
      },
    };

    const view = buildMockResponseView(raw);

    // Confirm raw JSON.stringify(view) omits non-enumerable derived fields.
    const naiveJson = JSON.parse(JSON.stringify(view)) as Record<string, unknown>;
    expect(naiveJson.output_text).toBeUndefined();
    expect(naiveJson.artifacts).toBeUndefined();
    expect(naiveJson.final_artifacts).toBeUndefined();
    expect(naiveJson.pending_inputs).toBeUndefined();

    // Explicit DTO retains all derived fields and sanitizes URLs/secrets.
    const dto = toResponseDto(view, "live");
    const serialized = JSON.parse(JSON.stringify(dto)) as typeof dto;

    expect(serialized.id).toBe("resp_1");
    expect(serialized.mode).toBe("live");
    expect(serialized.conversationId).toBe("conv_1");
    expect(serialized.phase).toBe("waiting_for_input");
    expect(serialized.sequenceNumber).toBe(4);
    expect(serialized.isTerminal).toBe(false);
    expect(serialized.isStopped).toBe(true);
    expect(serialized.outputText).toBe("Drafting product shot.");
    expect(serialized.artifacts).toHaveLength(1);
    expect(serialized.artifacts[0]?.files[0]?.url).toBe("https://cdn.example.com/mug.png");
    expect(serialized.artifacts[0]?.files[1]?.url).toBeNull();
    expect(serialized.artifacts[0]?.isSimulated).toBe(false);
    expect(serialized.finalArtifacts).toHaveLength(1);
    expect(serialized.pendingInputs).toHaveLength(1);
    expect(serialized.pendingInputs[0]?.kind).toBe("approval");
    expect(serialized.modelUsage).toEqual({
      scope: "conversation_model",
      inputTokens: 100,
      outputTokens: null,
    });
    expect(serialized.pendingSubmission?.error.message).toBe("Key [REDACTED] failed");
  });

  it("restricts data:image/svg+xml URLs strictly to mock mode", () => {
    const svg = "data:image/svg+xml;utf8,%3Csvg%2F%3E";
    expect(sanitizeMediaUrl(svg, "mock")).toBe(svg);
    expect(sanitizeMediaUrl(svg, "live")).toBeNull();
    expect(sanitizeMediaUrl("data:text/html,<script>x</script>", "mock")).toBeNull();
    expect(sanitizeMediaUrl("vbscript:msgbox(1)", "mock")).toBeNull();
    expect(sanitizeMediaUrl("https://cdn.fal.media/a.png", "live")).toBe(
      "https://cdn.fal.media/a.png",
    );
  });
});
