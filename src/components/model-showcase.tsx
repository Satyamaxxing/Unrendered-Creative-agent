"use client";

import { useState } from "react";
import { MODEL_GROUPS } from "@/lib/client/landing-content";
import { RevealOnScroll } from "./ui/reveal-on-scroll";
import styles from "./model-showcase.module.css";

const models = [
  { name: "FLUX.1 Schnell", provider: "Black Forest Labs", id: "fal-ai/flux/schnell" },
  { name: "FLUX.1 Dev", provider: "Black Forest Labs", id: "fal-ai/flux/dev" },
  { name: "Nano Banana 2.1", provider: "Google", id: "google/nano-banana-2.1" },
  { name: "GPT Image 2", provider: "OpenAI", id: "openai/gpt-image-2" },
];

// Each model has a distinct geometric signature, drawn locally from rotated ellipses.
function Signature({ index }: { index: number }) {
  return (
    <svg viewBox="-300 -210 600 420" aria-hidden="true" className={styles.art}>
      <g>
        {Array.from({ length: 108 }, (_, i) => {
          const t = i * Math.PI / 54;
          const wave = Math.sin(t * (index + 2));
          const x = [106 * Math.cos(t), 88 * Math.sin(2*t), 96 * Math.cos(t), 125 * Math.cos(t)][index];
          const y = [54 * Math.sin(2*t), 78 * Math.cos(t), 96 * Math.sin(t), 44 * Math.sin(3*t)][index];
          const angle = [42 * Math.sin(t), i * 5, i * 5, 58 * Math.cos(t)][index];
          return (
            <ellipse
              key={i}
              style={{ animationDelay: `-${i * (180 + index * 90)}ms` }}
              cx={0} cy={0}
              rx={index === 2 ? 91 : (105 + wave * 18).toFixed(2)}
              ry={index === 1 ? 35 : (62 + wave * 15).toFixed(2)}
              transform={`translate(${x?.toFixed(2)} ${y?.toFixed(2)}) rotate(${angle?.toFixed(2)})`}
              stroke={i < 36 ? "#ff965c" : "#f8f0d7"}
            />
          );
        })}
      </g>
    </svg>
  );
}

export function ModelShowcase() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const selected = models[index]!;
  return (
    <section id="models" aria-labelledby="models-heading" className={styles.section}>
      <RevealOnScroll className={styles.intro}>
        <h2 className="font-display" id="models-heading">
          Different models.<br />One conversation.
        </h2>
        <p>Explore the models behind your images. You review the proposed model before each live generation.</p>
        <div className={styles.list} role="group" aria-label="Explore image models">
          {models.map((model, i) => (
            <button
              key={model.id}
              type="button"
              aria-pressed={i === index}
              aria-controls="model-preview"
              onPointerEnter={event => { if (event.pointerType === "mouse") setIndex(i); }}
              onClick={() => setIndex(i)}
              onFocus={() => setIndex(i)}
            >
              <span className="font-mono">0{i + 1}</span>
              {model.name}
              <span aria-hidden="true">↗</span>
            </button>
          ))}
        </div>
      </RevealOnScroll>
      <RevealOnScroll className={styles.panel} delayMs={90}>
        <div className={styles.toolbar}>
          <span>{selected.provider}</span>
          <span>0{index + 1} / 04</span>
          <button type="button" aria-label={paused ? "Resume artwork animation" : "Pause artwork animation"} onClick={() => setPaused(!paused)}>
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
              <path d={paused ? "M4 1 15 8 4 15Z" : "M3 2h4v12H3zM9 2h4v12H9z"} />
            </svg>
          </button>
        </div>
        <div data-paused={paused} id="model-preview" aria-live="polite" aria-atomic="true">
          <Signature key={selected.id} index={index} />
          <h3 className="font-display">{selected.name}</h3>
          <p>{MODEL_GROUPS.filter(group => group.models.some(model => model.id === selected.id || model.id === selected.id + "/edit")).map(group => group.title).join(" · ")}</p>
        </div>
        <details>
          <summary>Model details</summary>
          {MODEL_GROUPS.map(group => group.models.filter(model => model.id === selected.id || model.id === selected.id + "/edit").map(model => (
            <div key={model.id} className={styles.endpoint}>
              <code>{model.id}</code>
              <span>{model.verificationNote}</span>
            </div>
          )))}
        </details>
      </RevealOnScroll>
    </section>
  );
}
