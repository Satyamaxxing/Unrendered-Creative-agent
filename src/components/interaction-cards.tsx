"use client";

import { useState } from "react";
import type { AgentAnswer } from "@fal-ai/client";
import type { AgentMode } from "@/lib/agent/config";
import type {
  AgentResponseDto,
  InputRequestDto,
  PendingSubmissionDto,
} from "@/lib/agent/dto";
import {
  createInitialClarificationDraft,
  toggleClarificationOption,
  validateClarificationDraft,
  type ClarificationDraft,
  type ResolvedApprovalOperation,
} from "@/lib/client/studio-logic";
import {
  AlertCircleIcon,
  BrokenImageIcon,
  HelpCircleIcon,
  RefreshIcon,
} from "./icons";

interface ClarificationCardProps {
  request: Extract<InputRequestDto, { kind: "clarification" }>;
  isSubmitting: boolean;
  onSubmitAnswer: (inputRequestId: string, answer: AgentAnswer) => void;
}

export function ClarificationCard({
  request,
  isSubmitting,
  onSubmitAnswer,
}: ClarificationCardProps) {
  const [draft, setDraft] = useState<ClarificationDraft>(() =>
    createInitialClarificationDraft(request),
  );
  const [validationMessage, setValidationMessage] = useState<string | null>(null);

  function handleSubmit() {
    const result = validateClarificationDraft(request, draft);
    if (!result.valid) {
      setValidationMessage(result.message);
      return;
    }
    setValidationMessage(null);
    onSubmitAnswer(request.id, result.answer);
  }

  return (
    <article className="rounded-[20px] bg-hero-surface/60 border border-hero-border p-5 md:p-6 flex flex-col gap-5">
      <header className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <HelpCircleIcon className="w-[18px] h-[18px] text-secondary shrink-0" />
          <span className="font-label text-[12px] font-medium leading-4 text-secondary">
            Waiting for input
          </span>
        </div>
        <h2 className="font-display text-[22px] font-medium leading-7 tracking-[-0.015em] text-hero-ink">
          Clarify creative direction
        </h2>
        <p className="font-body text-[13px] leading-[18px] text-hero-ink/85 text-pretty">
          {request.prompt}
        </p>
      </header>

      <div className="flex flex-col gap-4">
        {request.questions.map((question, idx) => {
          const entry = draft[question.id] ?? { selectedOptionIds: [], text: "" };
          return (
            <fieldset key={question.id} className="flex flex-col gap-2 border-0 p-0 m-0">
              <legend className="font-label text-[13px] font-medium leading-5 text-hero-ink mb-1">
                {idx + 1}. {question.text}
                {question.multiple ? (
                  <span className="ml-1.5 font-mono text-[11px] font-normal text-hero-ink/85">
                    (select one or more)
                  </span>
                ) : null}
              </legend>

              {question.options.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {question.options.map((option) => {
                    const selected = entry.selectedOptionIds.includes(option.id);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={isSubmitting}
                        aria-pressed={selected}
                        onClick={() => {
                          setValidationMessage(null);
                          setDraft((prev) =>
                            toggleClarificationOption(prev, question, option.id),
                          );
                        }}
                        className={
                          selected
                            ? "inline-flex items-center px-3.5 py-2 rounded-full bg-hero-ink text-hero-bg font-label text-[12px] font-medium leading-4 transition-colors duration-120 cursor-pointer disabled:opacity-50"
                            : "inline-flex items-center px-3.5 py-2 rounded-full bg-hero-bg text-hero-ink border border-hero-border font-label text-[12px] font-medium leading-4 transition-colors duration-120 hover:bg-hero-surface-secondary cursor-pointer disabled:opacity-50"
                        }
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {question.allowText ? (
                <div className="pt-1">
                  <label
                    htmlFor={`clarify-text-${question.id}`}
                    className="sr-only"
                  >
                    Optional note for {question.text}
                  </label>
                  <textarea
                    id={`clarify-text-${question.id}`}
                    rows={2}
                    disabled={isSubmitting}
                    value={entry.text}
                    onChange={(event) => {
                      setValidationMessage(null);
                      const nextText = event.target.value;
                      setDraft((prev) => ({
                        ...prev,
                        [question.id]: {
                          selectedOptionIds:
                            prev[question.id]?.selectedOptionIds ?? [],
                          text: nextText,
                        },
                      }));
                    }}
                    placeholder="Or add a brief note in your own words…"
                    className="w-full rounded-[12px] bg-hero-surface border border-hero-border/80 px-3 py-2 font-body text-[13px] leading-[18px] text-hero-ink placeholder:text-hero-ink/85 resize-none disabled:opacity-50"
                  />
                </div>
              ) : null}
            </fieldset>
          );
        })}
      </div>

      {validationMessage ? (
        <p role="alert" className="font-body text-[13px] text-error">
          {validationMessage}
        </p>
      ) : null}

      <footer className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-hero-accent text-on-primary font-label text-[14px] font-medium leading-5 transition-colors duration-120 hover:bg-hero-accent-hover disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <span>{isSubmitting ? "Sending answers…" : "Send answers"}</span>
        </button>
      </footer>
    </article>
  );
}

interface ApprovalCardProps {
  request: Extract<InputRequestDto, { kind: "approval" }>;
  mode: AgentMode | null;
  resolvedOperation: ResolvedApprovalOperation | null;
  usageCost?: AgentResponseDto["usageCost"];
  isSubmitting: boolean;
  onSubmitAnswer: (inputRequestId: string, answer: AgentAnswer) => void;
}

function formatEstimatedUsd(amount: number): string {
  return `$${Number(amount.toFixed(4))}`;
}

export function ApprovalCard({
  request,
  mode,
  resolvedOperation,
  usageCost = null,
  isSubmitting,
  onSubmitAnswer,
}: ApprovalCardProps) {
  const canApprove = request.acceptedAnswers.includes("approve");
  const canReject = request.acceptedAnswers.includes("reject");
  const isLive = mode === "live";
  const costEstimate =
    isLive && usageCost
      ? usageCost.estimated !== null
        ? { label: "Estimated cost", value: `${formatEstimatedUsd(usageCost.estimated)} USD` }
        : usageCost.reserved !== null
          ? { label: "Reserved cost", value: `${formatEstimatedUsd(usageCost.reserved)} USD` }
          : null
      : null;

  const hasVerifiedLiveModel =
    resolvedOperation !== null &&
    resolvedOperation.modelName !== null &&
    resolvedOperation.isPermitted;
  const approveBlocked = isLive && !hasVerifiedLiveModel;

  const modelDisplay = resolvedOperation?.modelName ?? null;
  const blockReason = !isLive
    ? null
    : !resolvedOperation
      ? "The proposed operation could not be matched to an SDK operation entry, so live approval is blocked."
      : !modelDisplay
        ? "The proposed generation model could not be identified, so live approval is blocked."
        : !resolvedOperation.isPermitted
          ? `Proposed model "${modelDisplay}" is not in the six permitted GoStudio models, so live approval is blocked.`
          : null;

  return (
    <article className="rounded-[20px] bg-hero-surface/60 border border-hero-border p-5 md:p-6 flex flex-col gap-4">
      <header className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <HelpCircleIcon className="w-[18px] h-[18px] text-secondary shrink-0" />
            <span className="font-label text-[12px] font-medium leading-4 text-secondary">
              Approval required
            </span>
          </div>
          {isLive ? (
            <span
              className={
                hasVerifiedLiveModel
                  ? "font-label text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container"
                  : "font-label text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-error-container text-on-error-container"
              }
            >
              {hasVerifiedLiveModel ? "Permitted model" : "Blocked"}
            </span>
          ) : null}
        </div>
        <h2 className="font-display text-[22px] font-medium leading-7 tracking-[-0.015em] text-hero-ink">
          Confirm before generating
        </h2>
      </header>

      <div className="rounded-[12px] bg-hero-surface p-4 flex flex-col gap-2">
        <p className="font-body text-[14px] leading-[21px] text-hero-ink text-pretty">
          {request.prompt}
        </p>

        {resolvedOperation ? (
          <dl className="flex flex-col gap-1 pt-2 border-t border-hero-border/40 text-[12px]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="font-label text-hero-ink/85">
                {isLive ? "Proposed model" : "Proposed operation"}
              </dt>
              <dd className="font-mono text-hero-ink break-all">
                {modelDisplay ?? "Unknown"}
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="font-label text-hero-ink/85">Action</dt>
              <dd className="font-mono text-hero-ink/85">
                {resolvedOperation.operation.kind} · {resolvedOperation.operation.status}
              </dd>
            </div>
            {costEstimate ? (
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <dt className="font-label text-hero-ink/85">
                  {costEstimate.label}
                </dt>
                <dd className="font-mono text-hero-ink">
                  {costEstimate.value}
                </dd>
              </div>
            ) : null}
          </dl>
        ) : (
          <p className="font-mono text-[11px] leading-4 text-hero-ink/85 pt-1 border-t border-hero-border/40">
            Operation details unavailable in this snapshot.
          </p>
        )}
      </div>

      {blockReason ? (
        <p
          role="alert"
          className="font-body text-[13px] leading-[18px] text-error text-pretty"
        >
          {blockReason} You can decline this request safely.
        </p>
      ) : null}

      <footer className="flex flex-wrap items-center gap-2">
        {canApprove ? (
          <button
            type="button"
            disabled={isSubmitting || approveBlocked}
            onClick={() =>
              onSubmitAnswer(request.id, {
                kind: "approval",
                decision: "approve",
              })
            }
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-hero-accent text-on-primary font-label text-[14px] font-medium leading-5 transition-colors duration-120 hover:bg-hero-accent-hover disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSubmitting ? "Submitting…" : "Approve & generate"}
          </button>
        ) : null}
        {canReject ? (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() =>
              onSubmitAnswer(request.id, {
                kind: "approval",
                decision: "reject",
              })
            }
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-hero-surface text-hero-ink border border-hero-border font-label text-[14px] font-medium leading-5 transition-colors duration-120 hover:bg-hero-surface-secondary disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            Decline
          </button>
        ) : null}
      </footer>
    </article>
  );
}

interface PendingSubmissionCardProps {
  pendingSubmission: PendingSubmissionDto | null;
  errorMessage?: string | null;
  isSubmitting: boolean;
  onRetrySavedAnswer: () => void;
}

export function PendingSubmissionCard({
  pendingSubmission,
  errorMessage,
  isSubmitting,
  onRetrySavedAnswer,
}: PendingSubmissionCardProps) {
  const detail =
    pendingSubmission?.error.message ??
    errorMessage ??
    "Your answer was saved, but resuming the task did not complete.";

  return (
    <article
      role="alert"
      className="rounded-[20px] bg-hero-surface/60 border border-hero-border p-5 md:p-6 flex flex-col gap-4"
    >
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertCircleIcon className="w-[18px] h-[18px] text-warning shrink-0" />
          <h2 className="font-display text-[22px] font-medium leading-7 text-hero-ink">
            Saved answer waiting to resume
          </h2>
        </div>
        <span className="font-label text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container">
          Action needed
        </span>
      </header>

      <p className="font-body text-[14px] leading-[21px] text-hero-ink/85 text-pretty">
        {detail} Retry using the exact saved answer and idempotency key so your decision is not applied twice.
      </p>

      <footer>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onRetrySavedAnswer}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-hero-accent text-on-primary font-label text-[14px] font-medium leading-5 transition-colors duration-120 hover:bg-hero-accent-hover disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <RefreshIcon className="w-4 h-4" />
          <span>{isSubmitting ? "Retrying…" : "Retry saved answer"}</span>
        </button>
      </footer>
    </article>
  );
}

interface RecoveryErrorCardProps {
  title: string;
  badge: string;
  message: string;
  isRecoverable: boolean;
  isPartial?: boolean;
  isBusy?: boolean;
  onRetry?: () => void;
  retryLabel?: string;
  onSecondaryAction?: () => void;
  secondaryLabel?: string;
  footnote?: string;
}

export function RecoveryErrorCard({
  title,
  badge,
  message,
  isRecoverable,
  isPartial = false,
  isBusy = false,
  onRetry,
  retryLabel = "Retry safely",
  onSecondaryAction,
  secondaryLabel,
  footnote,
}: RecoveryErrorCardProps) {
  return (
    <article
      role="alert"
      className="rounded-[16px] workspace:rounded-[20px] bg-surface-container-lowest workspace:bg-hero-surface/60 border border-outline-variant workspace:border-hero-border p-5 md:p-6 shadow-[0_2px_10px_-4px_rgba(27,28,26,0.08)] flex flex-col gap-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertCircleIcon
            className={
              isPartial
                ? "w-[18px] h-[18px] text-warning shrink-0"
                : "w-[18px] h-[18px] text-error shrink-0"
            }
          />
          <h2 className="font-title text-[16px] font-semibold leading-6 workspace:font-display workspace:text-[22px] workspace:leading-7 workspace:font-medium text-on-surface workspace:text-hero-ink">
            {title}
          </h2>
        </div>
        <span
          className={
            isPartial
              ? "font-label text-[12px] font-medium px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container"
              : isRecoverable
                ? "font-label text-[12px] font-medium px-2.5 py-0.5 rounded-full bg-error-container text-on-error-container"
                : "font-label text-[12px] font-medium px-2.5 py-0.5 rounded-full bg-surface-container-high workspace:bg-hero-surface-secondary text-on-surface-variant workspace:text-hero-ink/85"
          }
        >
          {badge}
        </span>
      </header>

      <div className="rounded-[12px] bg-surface-container-low workspace:bg-hero-surface border border-outline-variant/60 workspace:border-hero-border/60 p-5 flex flex-col items-center justify-center text-center gap-2.5">
        <div
          className={
            isPartial
              ? "w-11 h-11 rounded-full bg-warning-container flex items-center justify-center text-on-warning-container"
              : "w-11 h-11 rounded-full bg-error-container/70 flex items-center justify-center text-on-error-container"
          }
        >
          <BrokenImageIcon className="w-5 h-5" />
        </div>
        <p className="font-body text-[14px] leading-[21px] text-on-surface workspace:text-hero-ink text-pretty max-w-md">
          {message}
        </p>
      </div>

      {onRetry || onSecondaryAction ? (
        <footer className="flex flex-wrap items-center gap-2">
          {onRetry ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={onRetry}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-primary workspace:bg-hero-accent text-on-primary font-label text-[14px] font-medium leading-5 transition-colors duration-120 hover:bg-primary-container workspace:hover:bg-hero-accent-hover disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <RefreshIcon className="w-4 h-4" />
              <span>{isBusy ? "Retrying…" : retryLabel}</span>
            </button>
          ) : null}
          {onSecondaryAction && secondaryLabel ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={onSecondaryAction}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-surface-container-low workspace:bg-hero-surface text-on-surface workspace:text-hero-ink border border-outline-variant workspace:border-hero-border font-label text-[14px] font-medium leading-5 transition-colors duration-120 hover:bg-surface-container workspace:hover:bg-hero-surface-secondary disabled:opacity-50 cursor-pointer"
            >
              {secondaryLabel}
            </button>
          ) : null}
        </footer>
      ) : null}

      {footnote ? (
        <p className="font-body text-[12px] leading-4 text-on-surface-variant workspace:text-hero-ink/85">
          {footnote}
        </p>
      ) : null}
    </article>
  );
}
