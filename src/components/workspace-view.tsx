"use client";

import type { KeyboardEvent, RefObject } from "react";
import type { AgentAnswer } from "@fal-ai/client";
import type { AgentMode } from "@/lib/agent/config";
import type { AgentResponseDto } from "@/lib/agent/dto";
import type { MockScenario } from "@/lib/agent/types";
import {
  MOCK_SCENARIO_OPTIONS,
  QUICK_REFINEMENTS,
} from "@/lib/client/constants";
import type { ConversationTurn } from "@/lib/client/storage";
import {
  deriveDisplayStatus,
  extractAssistantMessages,
  formatStatusLabel,
  getCompletedModelName,
  resolveApprovalOperation,
  type StudioTake,
} from "@/lib/client/studio-logic";
import { ArtworkStage } from "./artwork-stage";
import { ArrowUpIcon, EditNoteIcon, PaletteIcon } from "./icons";
import {
  ApprovalCard,
  ClarificationCard,
  PendingSubmissionCard,
} from "./interaction-cards";
import { ProgressCard } from "./progress-card";

interface WorkspaceViewProps {
  mode: AgentMode | null;
  sessionTitle: string;
  turns: ConversationTurn[];
  takes: StudioTake[];
  selectedTake: StudioTake | null;
  onSelectTake: (artifactId: string) => void;
  onExpandTake: () => void;
  activeResponse: AgentResponseDto | null;
  isSubmittingCreate: boolean;
  isSubmittingAnswer: boolean;
  isPolling: boolean;
  hasPendingSubmissionRetry: boolean;
  pendingAnswerError: string | null;
  onSubmitAnswer: (inputRequestId: string, answer: AgentAnswer) => void;
  onRetrySavedAnswer: () => void;
  composerPrompt: string;
  onComposerPromptChange: (value: string) => void;
  onSubmitFollowUp: () => void;
  canSubmitFollowUp: boolean;
  mockScenario: MockScenario;
  onMockScenarioChange: (scenario: MockScenario) => void;
  composerRef: RefObject<HTMLTextAreaElement | null>;
  hasBlockingRecovery?: boolean;
  recoverySlot?: React.ReactNode;
  currentOrigin?: string;
}

export function WorkspaceView({
  mode,
  sessionTitle,
  turns,
  takes,
  selectedTake,
  onSelectTake,
  onExpandTake,
  activeResponse,
  isSubmittingCreate,
  isSubmittingAnswer,
  isPolling,
  hasPendingSubmissionRetry,
  pendingAnswerError,
  onSubmitAnswer,
  onRetrySavedAnswer,
  composerPrompt,
  onComposerPromptChange,
  onSubmitFollowUp,
  canSubmitFollowUp,
  mockScenario,
  onMockScenarioChange,
  composerRef,
  hasBlockingRecovery = false,
  recoverySlot,
  currentOrigin,
}: WorkspaceViewProps) {
  const isGenerating =
    isSubmittingCreate ||
    isPolling ||
    (activeResponse !== null &&
      !activeResponse.isStopped &&
      (activeResponse.status === "queued" ||
        activeResponse.status === "in_progress"));

  const displayStatus = deriveDisplayStatus(activeResponse, isSubmittingCreate);
  const statusLabel = formatStatusLabel(displayStatus);
  const nextTakeNumber = takes.length + 1;

  const badgeClass =
    displayStatus === "completed"
      ? "font-label text-[12px] font-medium px-3 py-1 rounded-full bg-success-container text-on-success-container"
      : displayStatus === "waiting_for_input"
        ? "font-label text-[12px] font-medium px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container"
        : displayStatus === "failed" || displayStatus === "incomplete"
          ? "font-label text-[12px] font-medium px-3 py-1 rounded-full bg-error-container text-on-error-container"
          : "font-mono text-[12px] px-2 py-1 text-secondary";

  const pendingInputs = activeResponse?.pendingInputs ?? [];
  const showPendingSubmission =
    hasPendingSubmissionRetry || activeResponse?.pendingSubmission !== null;

  const composerLocked =
    isSubmittingCreate ||
    isSubmittingAnswer ||
    isGenerating ||
    pendingInputs.length > 0 ||
    showPendingSubmission ||
    hasBlockingRecovery;

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (canSubmitFollowUp) {
        onSubmitFollowUp();
      }
    }
  }

  function handleQuickRefinement(instruction: string) {
    onComposerPromptChange(instruction);
    composerRef.current?.focus();
  }

  return (
    <main className="flex-1 w-full max-w-screen-xl mx-auto px-4 md:px-8 py-7 md:py-10 flex flex-col gap-7 md:gap-9">
      {/* Session Title Bar */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-hero-border pb-5 md:pb-7">
        <div className="flex flex-col gap-2 min-w-0 max-w-full">
          <h1 className="font-display text-[26px] md:text-[36px] leading-[1.12] tracking-[-0.025em] font-medium text-hero-ink text-balance break-words">
            {sessionTitle}
          </h1>
          <span className="font-mono text-[12px] leading-4 text-hero-ink/85">
            {takes.length === 0
              ? "Session active · No takes yet"
              : `Session · ${takes.length} ${takes.length === 1 ? "take" : "takes"}`}
          </span>
        </div>
        <span className={badgeClass}>{statusLabel}</span>
      </div>

      {/* Asymmetric Split Workspace (mobile: artwork stage prominent after conversation or above?) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Right on desktop, first on mobile when artwork exists */}
        <section
          aria-label="Artwork stage"
          className="min-w-0 lg:col-span-7 lg:order-2"
        >
          <ArtworkStage
            takes={takes}
            selectedTake={selectedTake}
            onSelectTake={onSelectTake}
            onExpand={onExpandTake}
            isGenerating={isGenerating}
            displayStatus={displayStatus}
            nextTakeNumber={nextTakeNumber}
            currentOrigin={currentOrigin}
          />
        </section>

        {/* Left on desktop: Conversation stream, progress, clarifications, errors */}
        <section
          aria-label="Creative conversation"
          className="min-w-0 lg:col-span-5 lg:order-1 flex flex-col gap-4"
        >
          {turns.map((turn) => {
            const resp = turn.response;
            const messages = extractAssistantMessages(resp);
            const turnStatus = resp ? deriveDisplayStatus(resp, false) : null;
            const turnHasArtifact = (resp?.artifacts.length ?? 0) > 0;
            const completedModel = getCompletedModelName(resp);

            return (
              <div key={turn.id} className="flex flex-col gap-3">
                <div className="self-end max-w-[94%] rounded-[20px] rounded-tr-md border border-hero-border bg-hero-surface-secondary/70 px-4 py-3.5 md:px-5">
                  <p className="font-body text-[15px] leading-6 text-hero-ink whitespace-pre-wrap break-words text-pretty">
                    {turn.userPrompt}
                  </p>
                </div>

                {messages.map((msg, idx) => {
                  const isLastMessage = idx === messages.length - 1;
                  return (
                    <article
                      key={msg.id}
                      className="rounded-[20px] rounded-tl-md bg-hero-surface/60 border border-hero-border p-4 md:p-5 flex flex-col gap-3"
                    >
                      <header className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <PaletteIcon className="w-4 h-4 text-hero-accent shrink-0" />
                          <span className="font-label text-[12px] font-medium text-hero-ink">
                            {msg.isPreApprovalNote
                              ? "Creative agent · pre-approval note"
                              : "Creative agent"}
                          </span>
                        </div>
                        {isLastMessage &&
                        turnStatus === "completed" &&
                        turnHasArtifact ? (
                          <span className="font-label text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container">
                            Ready
                          </span>
                        ) : isLastMessage &&
                          (turnStatus === "failed" ||
                            turnStatus === "incomplete") ? (
                          <span className="font-label text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container">
                            {formatStatusLabel(turnStatus)}
                          </span>
                        ) : null}
                      </header>
                      <p
                        className={
                          msg.isPreApprovalNote
                            ? "font-body text-[15px] leading-6 text-hero-ink/85 whitespace-pre-wrap break-words text-pretty"
                            : "font-body text-[15px] leading-6 text-hero-ink whitespace-pre-wrap break-words text-pretty"
                        }
                      >
                        {msg.text}
                      </p>
                      {msg.showCompletionUpdate ? (
                        <p className="font-body text-[12px] leading-[18px] text-success pt-2 border-t border-hero-border/40">
                          Update: approved and completed
                          {completedModel ? ` using ${completedModel}` : ""}. The finished visual is shown on the stage.
                        </p>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            );
          })}

          {isGenerating ? (
            <ProgressCard
              response={activeResponse}
              isSubmitting={isSubmittingCreate}
              takeNumber={nextTakeNumber}
              hasPreviousTakes={takes.length > 0}
            />
          ) : null}

          {showPendingSubmission ? (
            <PendingSubmissionCard
              pendingSubmission={activeResponse?.pendingSubmission ?? null}
              errorMessage={pendingAnswerError}
              isSubmitting={isSubmittingAnswer}
              onRetrySavedAnswer={onRetrySavedAnswer}
            />
          ) : pendingInputs.length > 0 ? (
            pendingInputs.map((req) =>
              req.kind === "clarification" ? (
                <ClarificationCard
                  key={req.id}
                  request={req}
                  isSubmitting={isSubmittingAnswer}
                  onSubmitAnswer={onSubmitAnswer}
                />
              ) : (
                <ApprovalCard
                  key={req.id}
                  request={req}
                  mode={mode}
                  resolvedOperation={resolveApprovalOperation(activeResponse, req)}
                  usageCost={activeResponse?.usageCost ?? null}
                  isSubmitting={isSubmittingAnswer}
                  onSubmitAnswer={onSubmitAnswer}
                />
              ),
            )
          ) : null}

          {recoverySlot}

          {selectedTake && !isGenerating && pendingInputs.length === 0 && !showPendingSubmission ? (
            <div className="flex flex-col gap-2 pt-1">
              <span className="font-label text-[12px] font-medium text-hero-ink/85">
                Quick refinements
              </span>
              <div className="flex flex-wrap gap-2">
                {QUICK_REFINEMENTS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleQuickRefinement(item.instruction)}
                    className="inline-flex items-center px-3.5 py-2 rounded-full bg-hero-bg text-hero-ink border border-hero-border font-label text-[12px] font-medium transition-colors duration-120 hover:bg-hero-surface-secondary cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </div>

      {/* Docked Refinement Composer */}
      <div className="w-full max-w-4xl mx-auto pt-1 flex flex-col gap-2">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (canSubmitFollowUp) onSubmitFollowUp();
          }}
          className={
            composerLocked
              ? "flex items-center gap-2.5 w-full px-4 py-2.5 rounded-[24px] bg-hero-surface border border-hero-border"
              : "flex items-center gap-2.5 w-full px-4 py-2.5 rounded-[24px] bg-hero-surface/50 border border-hero-border shadow-[0_12px_28px_-24px_rgba(53,61,106,0.3)] focus-within:border-hero-accent focus-within:ring-1 focus-within:ring-hero-accent/40 transition-colors"
          }
        >
          <label htmlFor="refinement-prompt" className="sr-only">
            Follow-up instruction
          </label>
          <EditNoteIcon className="w-[18px] h-[18px] text-hero-ink/85 shrink-0" />
          <textarea
            ref={composerRef}
            id="refinement-prompt"
            rows={1}
            disabled={composerLocked}
            value={composerPrompt}
            onChange={(event) => onComposerPromptChange(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder={
              isGenerating
                ? `Generating Take ${nextTakeNumber} — composer unlocks when ready…`
                : pendingInputs.length > 0 || showPendingSubmission
                  ? "Respond to the prompt above to continue…"
                  : selectedTake
                    ? `Refine Take ${selectedTake.takeNumber} or describe your next change…`
                    : "Describe a visual or adjustment…"
            }
            className="flex-1 min-w-0 bg-transparent border-0 p-0 py-1.5 font-body text-[14px] leading-5 text-hero-ink placeholder:text-hero-ink/85 resize-none focus:outline-none disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!canSubmitFollowUp}
            aria-label="Send follow-up instruction"
            className="inline-flex items-center justify-center size-10 rounded-full bg-hero-accent text-on-primary shrink-0 transition-colors duration-120 hover:bg-hero-accent-hover disabled:bg-hero-surface-secondary disabled:text-hero-ink/85 disabled:cursor-not-allowed cursor-pointer"
          >
            <ArrowUpIcon className="w-4 h-4" />
          </button>
        </form>

        {mode === "mock" ? (
          <div className="flex justify-center">
            <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-hero-ink/85">
              <span>Demo scenario for next turn:</span>
              <select
                aria-label="Mock test scenario for next turn"
                value={mockScenario}
                onChange={(event) =>
                  onMockScenarioChange(event.target.value as MockScenario)
                }
                className="rounded-full bg-hero-surface border border-hero-border/80 px-2.5 py-1 text-[11px] font-mono text-hero-ink focus-visible:outline-hero-accent cursor-pointer"
              >
                {MOCK_SCENARIO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : null}
      </div>
    </main>
  );
}
