"use client";

import { useState } from "react";
import {
  deriveDownloadAction,
  formatArtifactMeta,
  formatStatusLabel,
  type DisplayStageStatus,
  type StudioTake,
} from "@/lib/client/studio-logic";
import {
  BrokenImageIcon,
  DownloadIcon,
  ExpandIcon,
  ExternalLinkIcon,
  HourglassIcon,
} from "./icons";

interface ArtworkStageProps {
  takes: StudioTake[];
  selectedTake: StudioTake | null;
  onSelectTake: (artifactId: string) => void;
  onExpand: () => void;
  isGenerating: boolean;
  displayStatus: DisplayStageStatus;
  nextTakeNumber: number;
  currentOrigin?: string;
}

export function ArtworkStage({
  takes,
  selectedTake,
  onSelectTake,
  onExpand,
  isGenerating,
  displayStatus,
  nextTakeNumber,
  currentOrigin,
}: ArtworkStageProps) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  const file = selectedTake?.primaryFile ?? null;
  const mediaUrl = file?.url ?? null;
  const isBroken = mediaUrl !== null && brokenUrl === mediaUrl;
  const isVideo = selectedTake?.artifact.mediaType === "video";
  const downloadAction = selectedTake
    ? deriveDownloadAction(file, selectedTake.takeNumber, currentOrigin)
    : null;
  const metaText = selectedTake
    ? formatArtifactMeta(
        file,
        selectedTake.artifact.isSimulated,
        selectedTake.modelName,
      )
    : "";

  const headerTitle = selectedTake
    ? `Take ${selectedTake.takeNumber}`
    : isGenerating
      ? `Take ${nextTakeNumber}`
      : "Studio stage";

  return (
    <article className="rounded-[24px] bg-hero-surface/65 border border-hero-border p-4 md:p-5 shadow-[0_18px_40px_-32px_rgba(53,61,106,0.3)] flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className="font-display text-[23px] font-medium leading-7 text-hero-ink">
            {headerTitle}
          </h2>
          {metaText ? (
            <span className="font-mono text-[12px] leading-4 text-hero-ink/85">
              {metaText}
            </span>
          ) : isGenerating ? (
            <span className="font-mono text-[12px] leading-4 text-secondary">
              {formatStatusLabel(displayStatus)}
            </span>
          ) : null}
        </div>

        {selectedTake && mediaUrl && !isBroken && !isVideo ? (
          <button
            type="button"
            onClick={onExpand}
            aria-label="Open full-size preview"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-hero-surface text-hero-ink border border-hero-border/60 transition-colors duration-120 hover:bg-hero-surface-secondary cursor-pointer"
          >
            <ExpandIcon className="w-4 h-4" />
          </button>
        ) : null}
      </header>

      {/* Gallery Matte Frame */}
      <div className="relative w-full aspect-[4/3] overflow-hidden rounded-[16px] border border-hero-border bg-hero-bg p-2 sm:p-3 flex items-center justify-center">
        {selectedTake && mediaUrl && !isBroken ? (
          isVideo ? (
            <video
              controls
              src={mediaUrl}
              className="w-full h-full object-contain rounded-[8px] bg-hero-ink"
            />
          ) : (
            /* Renders dynamic runtime artifact URLs or simulated mock SVG data URLs */
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={mediaUrl}
              alt={`Generated visual — Take ${selectedTake.takeNumber}${selectedTake.artifact.isSimulated ? " (simulated mock output)" : ""}`}
              onError={() => setBrokenUrl(mediaUrl)}
              className={
                isGenerating
                  ? "w-full h-full object-contain rounded-[8px] opacity-35 transition-opacity duration-200"
                  : "w-full h-full object-contain rounded-[8px] shadow-xs transition-opacity duration-200"
              }
            />
          )
        ) : (
          <div className="flex flex-col items-center justify-center text-center gap-2 p-6 max-w-sm">
            <BrokenImageIcon className="w-7 h-7 text-hero-accent" />
            <p className="font-body text-[14px] leading-[21px] text-hero-ink/85">
              {isBroken
                ? "The generated media could not be loaded. It may have expired or failed to resolve."
                : isGenerating
                  ? "Your visual will appear here once ready."
                  : "No generated visual is available for this session yet."}
            </p>
          </div>
        )}

        {isGenerating && selectedTake ? (
          <div className="absolute inset-0 flex items-center justify-center p-4 pointer-events-none">
            <div className="rounded-[16px] bg-hero-bg/95 border border-hero-border px-6 py-4 shadow-sm flex flex-col items-center text-center gap-2 max-w-xs">
              <HourglassIcon className="w-5 h-5 text-secondary" />
              <p className="font-title text-[15px] font-semibold leading-5 text-hero-ink">
                {formatStatusLabel(displayStatus)} Take {nextTakeNumber}
              </p>
              <p className="font-body text-[13px] leading-[18px] text-hero-ink/85">
                Keeping Take {selectedTake.takeNumber} visible while the new take finishes.
              </p>
            </div>
          </div>
        ) : null}
      </div>

      {/* Take Selector & Truthful Action Bar */}
      <footer className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {takes.length > 0 ? (
            <div
              className="inline-flex flex-wrap items-center gap-1 bg-hero-surface p-1 rounded-full"
              role="group"
              aria-label="Available takes"
            >
              {takes.map((take) => {
                const active = selectedTake?.artifact.id === take.artifact.id;
                const thumbUrl = take.primaryFile?.url ?? null;
                return (
                  <button
                    key={take.artifact.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectTake(take.artifact.id)}
                    className={
                      active
                        ? "inline-flex items-center gap-1.5 pl-1.5 pr-3.5 py-1 rounded-full bg-hero-ink text-hero-bg font-label text-[12px] font-medium shadow-xs cursor-pointer"
                        : "inline-flex items-center gap-1.5 pl-1.5 pr-3.5 py-1 rounded-full text-hero-ink/85 font-label text-[12px] font-medium transition-colors duration-120 hover:text-hero-ink cursor-pointer"
                    }
                  >
                    {thumbUrl && take.artifact.mediaType !== "video" ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={thumbUrl}
                        alt=""
                        className="w-6 h-6 rounded-full object-cover bg-hero-surface-secondary"
                      />
                    ) : (
                      <span className="w-5 h-5 rounded-full bg-hero-surface-secondary inline-flex items-center justify-center font-mono text-[10px]">
                        {take.takeNumber}
                      </span>
                    )}
                    <span>Take {take.takeNumber}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="font-body text-[13px] text-hero-ink/85">
              {isGenerating
                ? "Waiting for the first artifact…"
                : "Takes appear here as artifacts return."}
            </span>
          )}
        </div>

        {downloadAction && downloadAction.kind !== "unavailable" && downloadAction.href ? (
          <div className="flex items-center gap-2 ml-auto">
            {downloadAction.kind === "download" ? (
              <a
                href={downloadAction.href}
                download={downloadAction.filename ?? undefined}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-hero-accent text-on-primary font-label text-[14px] font-medium leading-5 transition-colors duration-120 hover:bg-hero-accent-hover"
              >
                <DownloadIcon className="w-4 h-4" />
                <span>{downloadAction.label}</span>
              </a>
            ) : (
              <a
                href={downloadAction.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-hero-accent text-on-primary font-label text-[14px] font-medium leading-5 transition-colors duration-120 hover:bg-hero-accent-hover"
              >
                <ExternalLinkIcon className="w-4 h-4" />
                <span>{downloadAction.label}</span>
              </a>
            )}
          </div>
        ) : null}
      </footer>
    </article>
  );
}
