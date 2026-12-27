import type { MockScenario } from "@/lib/agent/types";

export const POLL_INTERVAL_MS = 1_200;
export const STUDIO_STORAGE_KEY = "unrendered_studio_v1";

export const BRAND_NAME = "unrendered.";
export const BRAND_STATEMENT = "Everything begins with imagination.";
export const BRAND_TAGLINE = "Imagined by you. Rendered by AI.";

export interface StarterDirection {
  id: string;
  eyebrow: string;
  title: string;
  summary: string;
  imageSrc: string;
  imageAlt: string;
  prompt: string;
}

export const STARTER_DIRECTIONS: readonly StarterDirection[] = [
  {
    id: "brass-lamp",
    eyebrow: "Product editorial",
    title: "Architectural brass lamp",
    summary: "Warm travertine plinth with soft morning window shadows.",
    imageSrc: "/starters/brass-lamp.webp",
    imageAlt: "Brushed brass desk lamp resting on a warm travertine plinth",
    prompt:
      "Editorial product photograph of a minimalist brushed brass desk lamp on a warm travertine plinth, soft morning sunlight casting crisp shadows on an alabaster wall.",
  },
  {
    id: "botanical-serum",
    eyebrow: "Brand campaign",
    title: "Botanical serum launch",
    summary: "Amber glass on raw linen with soft diffused daylight.",
    imageSrc: "/starters/botanical-serum.webp",
    imageAlt: "Amber glass skincare dropper bottle on unbleached linen",
    prompt:
      "Clean campaign photo of an amber glass botanical skincare dropper bottle resting on natural unbleached linen beside a single eucalyptus sprig in diffused daylight.",
  },
  {
    id: "pourover-set",
    eyebrow: "Lookbook story",
    title: "Artisan pour-over set",
    summary: "Speckled stoneware on warm walnut in morning light.",
    imageSrc: "/starters/pourover-set.webp",
    imageAlt: "Hand-thrown stoneware coffee pour-over carafe on dark walnut",
    prompt:
      "Minimalist lifestyle photograph of a hand-thrown matte stoneware coffee pour-over carafe on a dark walnut counter with gentle morning sunlight.",
  },
];

export interface AspectRatioOption {
  id: "4:3" | "1:1" | "16:9";
  label: string;
  promptHint: string;
}

export const ASPECT_RATIO_OPTIONS: readonly AspectRatioOption[] = [
  {
    id: "4:3",
    label: "4:3 Editorial",
    promptHint: "Preferred framing: 4:3 editorial landscape.",
  },
  {
    id: "1:1",
    label: "1:1 Square",
    promptHint: "Preferred framing: 1:1 square composition.",
  },
  {
    id: "16:9",
    label: "16:9 Wide",
    promptHint: "Preferred framing: 16:9 wide hero framing.",
  },
];

export interface QuickRefinementOption {
  id: string;
  label: string;
  instruction: string;
}

/**
 * Generic creative follow-ups applicable to any subject (never tied to a sample lamp).
 */
export const QUICK_REFINEMENTS: readonly QuickRefinementOption[] = [
  {
    id: "soften-shadows",
    label: "Soften shadows",
    instruction: "Soften the shadows and use gentler diffused daylight.",
  },
  {
    id: "wider-crop",
    label: "Wider studio crop",
    instruction: "Pull the camera back for a wider studio crop with breathing room.",
  },
  {
    id: "cooler-daylight",
    label: "Cooler daylight",
    instruction: "Shift the lighting toward cooler, crisp natural daylight.",
  },
  {
    id: "warmer-light",
    label: "Warmer golden light",
    instruction: "Warm the lighting toward soft golden-hour sunlight.",
  },
  {
    id: "minimal-backdrop",
    label: "Cleaner backdrop",
    instruction: "Simplify the backdrop for a calmer, less cluttered composition.",
  },
];

export interface MockScenarioOption {
  value: MockScenario;
  label: string;
}

export const MOCK_SCENARIO_OPTIONS: readonly MockScenarioOption[] = [
  { value: "happy", label: "Standard (happy path)" },
  { value: "clarify", label: "Clarification questions" },
  { value: "approve", label: "Approval checkpoint" },
  { value: "pending_submission", label: "Saved answer retry" },
  { value: "lost_ack", label: "Lost acknowledgement" },
  { value: "partial_failure", label: "Partial failure" },
  { value: "execution_failure", label: "Execution failure" },
  { value: "insufficient_credits", label: "Insufficient credits" },
];
