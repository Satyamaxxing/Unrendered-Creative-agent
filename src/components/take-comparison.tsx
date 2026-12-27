"use client";

import { useState, type KeyboardEvent } from "react";
import { LIVE_TAKE_SHOWCASE } from "@/lib/client/landing-content";

type ComparisonTab = "take-1" | "take-2" | "compare";

const TABS: readonly { id: ComparisonTab; label: string }[] = [
  { id: "take-1", label: "Take 1" },
  { id: "take-2", label: "Take 2" },
  { id: "compare", label: "Side by side" },
];

/**
 * Static exhibition comparison using verified Phase 4D outputs saved locally as WebP.
 * Zero SDK execution, zero API calls, zero private IDs or signed URLs exposed.
 */
export function TakeComparison() {
  const [activeTab, setActiveTab] = useState<ComparisonTab>("compare");

  const take1 = LIVE_TAKE_SHOWCASE[0]!;
  const take2 = LIVE_TAKE_SHOWCASE[1]!;
  const focusedTake = activeTab === "take-1" ? take1 : take2;

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, idx: number) {
    let nextIdx: number | null = null;
    if (event.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    if (event.key === "ArrowLeft") nextIdx = (idx - 1 + TABS.length) % TABS.length;
    if (event.key === "Home") nextIdx = 0;
    if (event.key === "End") nextIdx = TABS.length - 1;
    if (nextIdx === null) return;
    event.preventDefault();
    const targetTab = TABS[nextIdx]!;
    setActiveTab(targetTab.id);
    const nextButton = event.currentTarget.parentElement?.querySelectorAll("button")[nextIdx];
    nextButton?.focus();
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Accessible switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Compare verified conversation takes"
          className="inline-flex items-center gap-1 p-1 rounded-full bg-hero-surface-secondary/90 border border-hero-border"
        >
          {TABS.map((tab, idx) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`showcase-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`showcase-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, idx)}
                className={
                  selected
                    ? "inline-flex items-center justify-center min-h-[36px] px-4 py-1.5 rounded-full bg-hero-ink text-hero-bg font-label text-[13px] font-medium leading-4 transition-colors duration-150 focus-visible:outline-hero-active cursor-pointer whitespace-nowrap"
                    : "inline-flex items-center justify-center min-h-[36px] px-4 py-1.5 rounded-full bg-transparent text-hero-ink/85 font-label text-[13px] font-medium leading-4 transition-colors duration-150 hover:text-hero-ink hover:bg-hero-surface/70 focus-visible:outline-hero-active cursor-pointer whitespace-nowrap"
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <span className="font-mono text-[11px] leading-4 text-hero-ink/80">
          Verified live output · Static showcase (no API calls)
        </span>
      </div>

      {/* Comparison viewport */}
      <div
        key={activeTab === "compare" ? "compare" : "single-hidden"}
        id="showcase-panel-compare"
        role="tabpanel"
        aria-labelledby="showcase-tab-compare"
        hidden={activeTab !== "compare"}
        className={
          activeTab === "compare"
            ? "unrendered-panel-in grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8"
            : "hidden"
        }
      >
        {LIVE_TAKE_SHOWCASE.map((take) => (
          <figure
            key={take.id}
            className="flex flex-col gap-3 rounded-[22px] bg-hero-surface border border-hero-border p-4 shadow-[0_14px_38px_-26px_rgba(53,61,106,0.2)]"
          >
            <div className="overflow-hidden rounded-[14px] bg-hero-surface-secondary aspect-square max-h-[460px] 2xl:max-h-[540px] w-full mx-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={take.imageSrc}
                alt={take.imageAlt}
                loading="eager"
                decoding="sync"
                width={1024}
                height={1024}
                className="w-full h-full object-cover"
              />
            </div>

            <figcaption className="flex flex-col gap-1.5 pt-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-title text-[15.5px] font-semibold leading-5 text-hero-ink">
                  {take.label}{" "}
                  <span className="font-body text-[12.5px] font-normal text-hero-ink/75">
                    · {take.turnLabel}
                  </span>
                </span>
                <span className="font-mono text-[11px] leading-4 text-hero-accent font-medium">
                  {take.model}
                </span>
              </div>

              <p className="font-body text-[12.5px] leading-[18px] text-hero-ink/85 text-pretty">
                “{take.prompt}”
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-hero-border text-[11px] text-hero-ink/75">
                <span className="font-body">{take.note}</span>
                <span className="font-mono shrink-0">{take.settledCostLabel}</span>
              </div>
            </figcaption>
          </figure>
        ))}
      </div>

      <figure
        key={activeTab === "compare" ? "single-hidden" : focusedTake.id}
        id={`showcase-panel-${focusedTake.id}`}
        role="tabpanel"
        aria-labelledby={`showcase-tab-${focusedTake.id}`}
        hidden={activeTab === "compare"}
        className={
          activeTab !== "compare"
            ? "unrendered-panel-in grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 lg:gap-10 items-center rounded-[24px] bg-hero-surface border border-hero-border p-5 sm:p-6 shadow-[0_14px_38px_-26px_rgba(53,61,106,0.2)]"
            : "hidden"
        }
      >
        <div className="overflow-hidden rounded-[16px] bg-hero-surface-secondary aspect-square max-h-[480px] 2xl:max-h-[560px] w-full mx-auto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={focusedTake.imageSrc}
            alt={focusedTake.imageAlt}
            loading="eager"
            decoding="sync"
            width={1024}
            height={1024}
            className="w-full h-full object-cover"
          />
        </div>

        <figcaption className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[11.5px] leading-4 text-hero-accent font-medium">
              {focusedTake.turnLabel} · {focusedTake.model}
            </span>
            <h3 className="font-display text-[28px] leading-[1.15] tracking-[-0.02em] font-medium text-hero-ink">
              {focusedTake.label}
            </h3>
          </div>

          <blockquote className="pl-4 border-l-2 border-hero-active font-body text-[14.5px] leading-6 text-hero-ink/90 text-pretty">
            “{focusedTake.prompt}”
          </blockquote>

          <p className="font-body text-[13.5px] leading-5 text-hero-ink/80 text-pretty">
            {focusedTake.note}
          </p>

          <div className="pt-3 border-t border-hero-border flex flex-wrap items-center justify-between gap-2 font-mono text-[11.5px] text-hero-ink/80">
            <span>Same conversation context</span>
            <span>{focusedTake.settledCostLabel}</span>
          </div>
        </figcaption>
      </figure>
    </div>
  );
}
