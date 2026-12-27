import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { StudioHeader } from "@/components/studio-header";

const actions = { liveVerified: true, sessionReady: true, onNewSession: vi.fn() };

describe("studio header mode indicator", () => {
  it("omits the live-mode badge in an active workspace", () => {
    const markup = renderToStaticMarkup(createElement(StudioHeader, { ...actions, mode: "live" }));

    expect(markup).not.toContain('data-testid="mode-indicator"');
    expect(markup).toContain("New session");
  });

  it("retains the demo indicator in a mock workspace", () => {
    const markup = renderToStaticMarkup(createElement(StudioHeader, { ...actions, mode: "mock" }));

    expect(markup).toContain('data-testid="mode-indicator"');
    expect(markup).toContain("No credits used");
  });

  it("retains the homepage Studio Mode control in live mode", () => {
    const markup = renderToStaticMarkup(createElement(StudioHeader, {
      ...actions,
      mode: "live",
      variant: "hero",
    }));

    expect(markup).toContain('aria-controls="studio-mode-popover"');
    expect(markup).toContain("Studio Mode");
  });
});
