import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

/**
 * Official unrendered. monogram as a compact pure vector SVG (~470 bytes, instant load).
 */
export function UnrenderedMark({ className = "h-[28px] w-auto", ...props }: IconProps) {
  return (
    <svg
      viewBox="8.00 4.65 84.00 90.70"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M8.35 5.00H35.17V60.00L40 71L48 79L62 84L79.08 83.78A41.65 39.46 0 0 1 8.35 55.54Z" fill="#5A2A1B" />
      <path d="M35.17 56.04V55.64A14.83 14.83 0 0 0 64.83 55.64V54.11H91.65V55.54A41.65 39.46 0 0 1 79.08 83.78A29.31 32.00 0 0 1 35.17 56.04Z" fill="#336070" />
      <path d="M50.05 5.00H91.65V44.51H82.10V14.55H50.05Z" fill="#691505" />
      <circle cx="67.93" cy="28.72" r="7.47" fill="#691505" />
    </svg>
  );
}

export function AtelierMark(props: IconProps) {
  return <UnrenderedMark {...props} />;
}

export function PlusIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M10 4.25v11.5M4.25 10h11.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

export function SparkleIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path
        d="M10 2.5l1.6 4.4 4.4 1.6-4.4 1.6L10 14.5l-1.6-4.4L4 8.5l4.4-1.6L10 2.5z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M15.5 13l.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6.6-1.7z" fill="currentColor" />
    </svg>
  );
}

export function ArrowUpIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M10 15.5V4.5M5.5 9L10 4.5 14.5 9" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function EditNoteIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M3.5 5.5h9M3.5 9.5h6M3.5 13.5h4.5M12.5 14.5l4-4 1.5 1.5-4 4-2 .5.5-2z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PaletteIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path
        d="M10 2.75a7.25 7.25 0 100 14.5c1.1 0 1.75-.65 1.75-1.5 0-.42-.16-.8-.43-1.1a1.45 1.45 0 011.08-2.4h1.35a3.5 3.5 0 003.5-3.5c0-3.3-3.25-6-7.25-6z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="6.75" cy="9.25" r="1" fill="currentColor" />
      <circle cx="9.25" cy="6.5" r="1" fill="currentColor" />
      <circle cx="13" cy="7.25" r="1" fill="currentColor" />
    </svg>
  );
}

export function ExpandIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M12.5 3.5h4v4M7.5 16.5h-4v-4M16.5 3.5l-5 5M3.5 16.5l5-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DownloadIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M10 3.5v9M6.25 8.75L10 12.5l3.75-3.75M4 15.5h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ExternalLinkIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M11.5 3.5h5v5M16.5 3.5l-7 7M8.5 5H5a1.5 1.5 0 00-1.5 1.5v8.5A1.5 1.5 0 005 16.5h8.5a1.5 1.5 0 001.5-1.5v-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CloseIcon({ className = "w-5 h-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

export function RefreshIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M15.8 7.5A6.25 6.25 0 004.7 6.3L3.5 7.5M3.5 3.75V7.5h3.75M4.2 12.5a6.25 6.25 0 0011.1 1.2l1.2-1.2M16.5 16.25V12.5h-3.75" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CheckCircleIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <circle cx="10" cy="10" r="7.25" stroke="currentColor" strokeWidth="1.6" />
      <path d="M6.8 10.2l2.1 2.1 4.4-4.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function HourglassIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M5.5 3.25h9M5.5 16.75h9M6.5 3.25c0 3.25 3.5 4.25 3.5 6.75s-3.5 3.5-3.5 6.75M13.5 3.25c0 3.25-3.5 4.25-3.5 6.75s3.5 3.5 3.5 6.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function HelpCircleIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <circle cx="10" cy="10" r="7.25" stroke="currentColor" strokeWidth="1.6" />
      <path d="M7.9 7.8a2.2 2.2 0 113.4 1.85c-.75.47-1.3.9-1.3 1.85" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="10" cy="14.2" r="0.9" fill="currentColor" />
    </svg>
  );
}

export function AlertCircleIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <circle cx="10" cy="10" r="7.25" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 6.25v4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="10" cy="13.8" r="0.9" fill="currentColor" />
    </svg>
  );
}

export function BrokenImageIcon({ className = "w-5 h-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3 15l4.5-4.5 3.5 3.5 3-3L21 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="8.5" cy="8.5" r="1.25" fill="currentColor" />
    </svg>
  );
}

export function SlidersIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M3.5 6h3M10.5 6h6M3.5 14h6M13.5 14h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8.5" cy="6" r="1.9" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="11.5" cy="14" r="1.9" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function UserIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <circle cx="10" cy="7.2" r="3.1" stroke="currentColor" strokeWidth="1.55" />
      <path d="M4.2 16.2c1.1-2.55 3.25-3.9 5.8-3.9s4.7 1.35 5.8 3.9" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" />
    </svg>
  );
}

export function EyeIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M2.25 10s2.8-5.25 7.75-5.25S17.75 10 17.75 10s-2.8 5.25-7.75 5.25S2.25 10 2.25 10z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="10" cy="10" r="2.25" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function EyeOffIcon({ className = "w-4 h-4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M3.5 3.5l13 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M8.3 4.95A8 8 0 0110 4.75c4.95 0 7.75 5.25 7.75 5.25a13.6 13.6 0 01-2.7 3.45M6.1 6.75A13.5 13.5 0 002.25 10s2.8 5.25 7.75 5.25a8.1 8.1 0 002.9-.53" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8.6 8.6a2.25 2.25 0 003 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
