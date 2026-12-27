"use client";

import { useEffect, useRef } from "react";
import {
  deriveDownloadAction,
  formatArtifactMeta,
  type StudioTake,
} from "@/lib/client/studio-logic";
import { CloseIcon, DownloadIcon, ExternalLinkIcon } from "./icons";

interface LightboxModalProps {
  take: StudioTake | null;
  onClose: () => void;
  currentOrigin?: string;
}

export function LightboxModal({
  take,
  onClose,
  currentOrigin,
}: LightboxModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!take) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [take, onClose]);

  if (!take || !take.primaryFile?.url) return null;

  const downloadAction = deriveDownloadAction(
    take.primaryFile,
    take.takeNumber,
    currentOrigin,
  );
  const meta = formatArtifactMeta(take.primaryFile, take.artifact.isSimulated);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Full-size preview of Take ${take.takeNumber}`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-hero-ink/85 flex items-center justify-center p-4 md:p-8"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="max-w-5xl w-full max-h-[calc(100dvh-2rem)] overflow-auto rounded-[22px] border border-hero-border bg-hero-bg p-4 md:p-6 flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 text-hero-ink">
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="font-display text-[23px] font-medium">
              Take {take.takeNumber}
            </span>
            {meta ? (
              <span className="font-mono text-[12px] text-hero-ink/85">
                {meta}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {downloadAction.href && downloadAction.kind === "download" ? (
              <a
                href={downloadAction.href}
                download={downloadAction.filename ?? undefined}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-hero-surface-secondary text-hero-ink font-label text-[12px] font-medium hover:bg-hero-surface-secondary-hover transition-colors"
              >
                <DownloadIcon className="w-4 h-4" />
                <span>{downloadAction.label}</span>
              </a>
            ) : downloadAction.href && downloadAction.kind === "open" ? (
              <a
                href={downloadAction.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-hero-surface-secondary text-hero-ink font-label text-[12px] font-medium hover:bg-hero-surface-secondary-hover transition-colors"
              >
                <ExternalLinkIcon className="w-4 h-4" />
                <span>{downloadAction.label}</span>
              </a>
            ) : null}

            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-hero-surface-secondary text-hero-ink hover:bg-hero-surface-secondary-hover transition-colors cursor-pointer"
            >
              <CloseIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={take.primaryFile.url}
          alt={`Full-size preview of Take ${take.takeNumber}`}
          className="w-full max-h-[76dvh] object-contain rounded-[16px] bg-hero-surface"
        />
      </div>
    </div>
  );
}
