"use client";

import type { AgentResponseDto } from "@/lib/agent/dto";
import {
  deriveDisplayStatus,
  formatStatusLabel,
} from "@/lib/client/studio-logic";
import { CheckCircleIcon, HourglassIcon } from "./icons";

interface ProgressCardProps {
  response: AgentResponseDto | null;
  isSubmitting: boolean;
  takeNumber: number;
  hasPreviousTakes: boolean;
}

export function ProgressCard({
  response,
  isSubmitting,
  takeNumber,
  hasPreviousTakes,
}: ProgressCardProps) {
  const status = deriveDisplayStatus(response, isSubmitting);
  const label = formatStatusLabel(status);
  const activities = response?.activities ?? [];

  const subtitle =
    status === "submitting"
      ? "Sending your request and reserving a safe idempotency key."
      : status === "queued"
        ? "Waiting in line for the creative agent to begin."
        : "The creative agent is working on your visual.";

  return (
    <article
      aria-live="polite"
      className="rounded-[16px] bg-surface-container-lowest border border-outline-variant p-5 md:p-6 flex flex-col gap-4"
    >
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HourglassIcon className="w-[18px] h-[18px] text-secondary shrink-0" />
          <h2 className="font-title text-[15px] font-semibold leading-5 text-on-surface">
            Working on Take {takeNumber}
          </h2>
        </div>
        <span className="font-mono text-[12px] leading-4 text-secondary">
          {label}
        </span>
      </header>

      {activities.length > 0 ? (
        <ol className="flex flex-col gap-2" aria-label="Reported agent activities">
          {activities.map((activity) => {
            const done = activity.status === "completed";
            return (
              <li
                key={activity.id}
                className={
                  done
                    ? "flex items-center gap-2.5 rounded-[12px] bg-surface-container-low px-3.5 py-2.5"
                    : "flex items-center gap-2.5 rounded-[12px] bg-secondary-container/40 border border-secondary/30 px-3.5 py-2.5"
                }
              >
                {done ? (
                  <CheckCircleIcon className="w-[18px] h-[18px] text-success shrink-0" />
                ) : (
                  <HourglassIcon className="w-[18px] h-[18px] text-secondary shrink-0" />
                )}
                <span className="font-label text-[12px] font-medium leading-4 text-on-surface">
                  {activity.label}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="font-body text-[13px] leading-[18px] text-on-surface-variant text-pretty">
          {subtitle}
        </p>
      )}

      <div
        className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden"
        role="progressbar"
        aria-label={`${label} — indeterminate progress`}
      >
        <div className="atelier-indeterminate-bar h-full rounded-full bg-secondary" />
      </div>

      {hasPreviousTakes ? (
        <p className="font-body text-[13px] leading-[18px] text-on-surface-variant">
          Earlier takes remain available while this one finishes.
        </p>
      ) : null}
    </article>
  );
}
