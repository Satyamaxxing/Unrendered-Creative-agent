"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export type RevealVariant =
  | "fade-up"
  | "image-unveil"
  | "slide-left"
  | "slide-right"
  | "line-grow";

interface RevealOnScrollProps {
  children?: ReactNode;
  className?: string;
  delayMs?: number;
  variant?: RevealVariant;
  durationMs?: number;
}

const EASE_EDITORIAL = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Editorial reveal-on-scroll wrapper using GPU-composited properties only.
 * Respects `prefers-reduced-motion: reduce` by rendering content immediately at rest.
 */
export function RevealOnScroll({
  children,
  className = "",
  delayMs = 0,
  variant = "fade-up",
  durationMs,
}: RevealOnScrollProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<"above" | "below" | "visible">("below");
  const visible = phase === "visible";
  const above = phase === "above";

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (
      typeof window !== "undefined" &&
      (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        typeof IntersectionObserver === "undefined")
    ) {
      queueMicrotask(() => setPhase("visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        if (entry.isIntersecting) setPhase("visible");
        else setPhase(entry.boundingClientRect.bottom <= 0 ? "above" : "below");
      },
      { rootMargin: "12px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const defaultDuration =
    variant === "line-grow" ? 950 : variant === "image-unveil" ? 920 : 760;
  const ms = durationMs ?? defaultDuration;

  const hiddenStyle = (): React.CSSProperties => {
    switch (variant) {
      case "image-unveil":
        return {
          opacity: 0.2,
          clipPath: above ? "inset(18% 0 0 0 round 16px)" : "inset(0 0 18% 0 round 16px)",
          transform: above ? "translateY(-22px) scale(.96)" : "translateY(22px) scale(.96)",
        };
      case "slide-left":
        return {
          opacity: 0,
          transform: "translate3d(-22px, 0, 0)",
        };
      case "slide-right":
        return {
          opacity: 0,
          transform: "translate3d(22px, 0, 0)",
        };
      case "line-grow":
        return {
          opacity: 0.4,
          transform: "scaleX(0)",
          transformOrigin: "left center",
        };
      case "fade-up":
      default:
        return {
          opacity: 0,
          transform: above ? "translateY(-28px)" : "translateY(28px)",
        };
    }
  };

  const shownStyle = (): React.CSSProperties => {
    switch (variant) {
      case "image-unveil":
        return {
          opacity: 1,
          clipPath: "inset(0% 0% 0% 0% round 0px)",
          transform: "scale(1)",
        };
      case "line-grow":
        return {
          opacity: 1,
          transform: "scaleX(1)",
          transformOrigin: "left center",
        };
      default:
        return {
          opacity: 1,
          transform: "translate3d(0, 0, 0)",
        };
    }
  };

  const transitionProperty =
    variant === "image-unveil"
      ? "opacity, transform, clip-path"
      : "opacity, transform";

  return (
    <div
      ref={ref}
      data-revealed={visible}
      onFocusCapture={() => setPhase("visible")}
      style={{
        ...(visible ? shownStyle() : hiddenStyle()),
        transitionProperty,
        transitionDuration: visible ? `${ms}ms` : "0ms",
        transitionTimingFunction: EASE_EDITORIAL,
        transitionDelay: visible && delayMs > 0 ? `${delayMs}ms` : undefined,
      }}
      className={`motion-reduce:!opacity-100 motion-reduce:!transform-none motion-reduce:![clip-path:none] motion-reduce:!transition-none focus-within:!opacity-100 focus-within:!transform-none focus-within:![clip-path:none] focus-within:!transition-none ${className}`}
    >
      {children}
    </div>
  );
}
