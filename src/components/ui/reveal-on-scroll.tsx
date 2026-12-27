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
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (
      typeof window !== "undefined" &&
      (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        typeof IntersectionObserver === "undefined")
    ) {
      queueMicrotask(() => setVisible(true));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -24px 0px" },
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
          clipPath: "inset(0% 0% 14% 0% round 16px)",
          transform: "translateY(18px) scale(0.985)",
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
          transform: "translate3d(0, 22px, 0)",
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
      onFocusCapture={() => setVisible(true)}
      style={{
        ...(visible ? shownStyle() : hiddenStyle()),
        transitionProperty,
        transitionDuration: `${ms}ms`,
        transitionTimingFunction: EASE_EDITORIAL,
        transitionDelay: delayMs > 0 ? `${delayMs}ms` : undefined,
      }}
      className={`motion-reduce:!opacity-100 motion-reduce:!transform-none motion-reduce:![clip-path:none] motion-reduce:!transition-none focus-within:!opacity-100 focus-within:!transform-none focus-within:![clip-path:none] focus-within:!transition-none ${className}`}
    >
      {children}
    </div>
  );
}
