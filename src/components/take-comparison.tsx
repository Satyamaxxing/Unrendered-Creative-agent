"use client";

import { useState, type KeyboardEvent } from "react";
import { LIVE_TAKE_SHOWCASE } from "@/lib/client/landing-content";

import styles from "./take-comparison.module.css";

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
    <div className={styles.comparison}>
      <div role="tablist" aria-label="Compare image takes" className={styles.tabs}>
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
              className="font-label"
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {TABS.map(({ id }) => (
        <div
          key={id}
          id={`showcase-panel-${id}`}
          role="tabpanel"
          aria-labelledby={`showcase-tab-${id}`}
          hidden={activeTab !== id}
          className={id === "compare" ? styles.pair : styles.single}
        >
          {activeTab === id && LIVE_TAKE_SHOWCASE
            .filter(take => id === "compare" || take.id === id)
            .map(take => (
              <figure key={take.id} className="unrendered-panel-in">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={take.imageSrc} alt={take.imageAlt} width={1024} height={1024} loading="lazy" decoding="async" />
                <figcaption className="font-body">
                  <span className="font-label">{take.label}</span>
                  <h3 className="font-display">
                    {take.id === "take-1" ? "The original shot" : "The refined shot"}
                  </h3>
                  <p>
                    {take.id === "take-1"
                      ? "A blue ceramic mug on pale oak, lit by soft morning sunlight."
                      : "A sprig of eucalyptus and folded linen join the same mug in the same light."}
                  </p>
                  <details open={id !== "compare"}>
                    <summary className="font-label">Prompt &amp; details</summary>
                    <blockquote>“{take.prompt}”</blockquote>
                    <div className={styles.metadata}>
                      <code>{take.model}</code>
                      <span>{take.settledCostLabel}</span>
                    </div>
                  </details>
                </figcaption>
              </figure>
            ))}
        </div>
      ))}
    </div>
  );
}
