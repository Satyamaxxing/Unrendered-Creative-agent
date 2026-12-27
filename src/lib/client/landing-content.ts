import {
  ALLOWED_IMAGE_EDIT_MODELS,
  ALLOWED_TEXT_TO_IMAGE_MODELS,
} from "@/lib/agent/models";
import { STARTER_DIRECTIONS } from "./constants";

export interface NavAnchor {
  id: string;
  label: string;
  href: `#${string}`;
}

export const HERO_NAV_ANCHORS: readonly NavAnchor[] = [
  { id: "explore", label: "Explore", href: "#collection" },
  { id: "how-it-works", label: "How it works", href: "#how-it-works" },
  { id: "models", label: "Models", href: "#models" },
  { id: "faq", label: "FAQ", href: "#faq" },
];

export interface CollectionItem {
  id: string;
  eyebrow: string;
  title: string;
  summary: string;
  imageSrc: string;
  imageAlt: string;
  prompt: string;
  sourceLabel: "Illustrative prompt reference";
  aspectClass: string;
}

const [brassStarter, serumStarter, pouroverStarter] = STARTER_DIRECTIONS;

export const CREATIVE_COLLECTION: readonly CollectionItem[] = [
  {
    id: brassStarter!.id,
    eyebrow: brassStarter!.eyebrow,
    title: brassStarter!.title,
    summary: brassStarter!.summary,
    imageSrc: brassStarter!.imageSrc,
    imageAlt: brassStarter!.imageAlt,
    prompt: brassStarter!.prompt,
    sourceLabel: "Illustrative prompt reference",
    aspectClass: "aspect-[4/3]",
  },
  {
    id: serumStarter!.id,
    eyebrow: serumStarter!.eyebrow,
    title: serumStarter!.title,
    summary: serumStarter!.summary,
    imageSrc: serumStarter!.imageSrc,
    imageAlt: serumStarter!.imageAlt,
    prompt: serumStarter!.prompt,
    sourceLabel: "Illustrative prompt reference",
    aspectClass: "aspect-[4/3]",
  },
  {
    id: pouroverStarter!.id,
    eyebrow: pouroverStarter!.eyebrow,
    title: pouroverStarter!.title,
    summary: pouroverStarter!.summary,
    imageSrc: pouroverStarter!.imageSrc,
    imageAlt: pouroverStarter!.imageAlt,
    prompt: pouroverStarter!.prompt,
    sourceLabel: "Illustrative prompt reference",
    aspectClass: "aspect-[4/3]",
  },
  {
    id: "interior-concept",
    eyebrow: "Interior concept",
    title: "Quiet travertine studio desk",
    summary: "Architectural daylight, linen-bound books, and tactile brushed brass.",
    imageSrc: "/showcase/interior-desk-study.webp",
    imageAlt:
      "Minimalist travertine studio desk beside a tall sunlit window with a brass dome lamp and ceramic mug",
    prompt:
      "Architectural interior concept photograph of a quiet travertine studio desk beside a tall sunlit window, brushed brass dome lamp, stoneware mug, and neutral design books in soft natural daylight.",
    sourceLabel: "Illustrative prompt reference",
    aspectClass: "aspect-[4/3]",
  },
  {
    id: "editorial-dusk",
    eyebrow: "Editorial lighting",
    title: "Golden-hour study lamp",
    summary: "Low evening sun brushing across warm stone and deep forest linen.",
    imageSrc: "/showcase/editorial-dusk-lamp.webp",
    imageAlt:
      "Articulated brass desk lamp on pitted travertine next to a dark green notebook in warm evening sunlight",
    prompt:
      "Moody editorial still life of an articulated brass reading lamp on textured travertine stone beside a dark green cloth notebook and brass pen, illuminated by warm low golden-hour window light.",
    sourceLabel: "Illustrative prompt reference",
    aspectClass: "aspect-[4/3]",
  },
];

export interface WorkflowStep {
  number: string;
  title: string;
  description: string;
}

export const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    number: "01",
    title: "Imagine",
    description:
      "Describe the scene, subject, lighting, or mood in natural language — no rigid prompt template required.",
  },
  {
    number: "02",
    title: "Collaborate",
    description:
      "The creative agent interprets your brief and may ask clarifying questions before planning the image.",
  },
  {
    number: "03",
    title: "Approve",
    description:
      "Inspect the proposed operation, model name, and available cost estimate before approving generation.",
  },
  {
    number: "04",
    title: "Render",
    description:
      "Once approved, the agent runs the generation and reports honest lifecycle status until the artifact arrives.",
  },
  {
    number: "05",
    title: "Refine",
    description:
      "Continue in the same conversation to adjust props, light, or framing while earlier takes stay preserved.",
  },
];

export interface TakeShowcaseEntry {
  id: "take-1" | "take-2";
  label: string;
  turnLabel: string;
  model: string;
  imageSrc: string;
  imageAlt: string;
  prompt: string;
  note: string;
  settledCostLabel: string;
}

/**
 * Verified static outputs from Phase 4D live testing via @fal-ai/client@1.11.0-alpha.4.
 * Private conversation/response identifiers and expiring signed URLs are intentionally omitted.
 */
export const LIVE_TAKE_SHOWCASE: readonly TakeShowcaseEntry[] = [
  {
    id: "take-1",
    label: "Take 1",
    turnLabel: "Initial generation",
    model: "fal-ai/flux/schnell",
    imageSrc: "/showcase/ceramic-mug-take-1.webp",
    imageAlt:
      "Minimalist matte blue ceramic mug on a pale oak table in soft morning window sunlight",
    prompt:
      "Create one photorealistic product photograph of a minimalist blue ceramic mug on pale oak, illuminated by soft morning sunlight. Square composition, around 1 megapixel. Use fal-ai/flux/schnell.",
    note: "Generated first in a single conversation session and preserved untouched as the baseline take.",
    settledCostLabel: "Settled test cost: $0.003",
  },
  {
    id: "take-2",
    label: "Take 2",
    turnLabel: "Follow-up refinement",
    model: "google/nano-banana-2.1/edit",
    imageSrc: "/showcase/ceramic-mug-take-2.webp",
    imageAlt:
      "Same matte blue ceramic mug on pale oak refined with a folded linen napkin and a fresh sprig of eucalyptus",
    prompt:
      "Edit this exact blue ceramic mug photograph: keep the same mug shape, pale oak table, and soft morning window light, and place a small sprig of fresh eucalyptus and a folded linen napkin beside the mug. Generate one image only using google/nano-banana-2.1/edit.",
    note: "Refined in the same conversation context by referencing Take 1 — retaining mug shape, handle, table grain, and window shadow.",
    settledCostLabel: "Settled test cost: $0.0458",
  },
];

export interface UseCaseEntry {
  id: string;
  title: string;
  description: string;
  exampleLabel: string;
  prompt: string;
}

export const USE_CASES: readonly UseCaseEntry[] = [
  {
    id: "product-imagery",
    title: "Product photography",
    description: "Bring out texture with soft side light.",
    exampleLabel: "Matte ceramic mug on pale oak",
    prompt:
      "Photorealistic product photograph of a matte slate-blue ceramic mug resting on a pale oak table, soft morning window light casting a gentle diagonal shadow, clean plaster backdrop.",
  },
  {
    id: "brand-campaigns",
    title: "Brand campaigns",
    description: "Pair a signature product with a single prop.",
    exampleLabel: "Amber botanical bottle on linen",
    prompt:
      "Editorial brand campaign concept featuring an amber glass serum bottle on crinkled unbleached linen with a single eucalyptus stem, diffused overcast window daylight, generous negative space.",
  },
  {
    id: "social-visuals",
    title: "Social media",
    description: "Frame a morning ritual from above.",
    exampleLabel: "Morning iced espresso flat lay",
    prompt:
      "Bright editorial overhead photograph of a ribbed glass iced espresso beside a ceramic coaster on sunlit limestone, crisp morning shadows, calm minimal palette suitable for a social post.",
  },
  {
    id: "interior-architecture",
    title: "Interiors",
    description: "See how daylight falls on plaster and oak.",
    exampleLabel: "Plaster alcove with oak bench",
    prompt:
      "Architectural interior concept photograph of a warm lime-plaster alcove with a sculpted solid oak bench and a tall stoneware vessel, dappled afternoon sunlight through sheer curtains.",
  },
  {
    id: "editorial-imagery",
    title: "Editorial still life",
    description: "Leave space around a sculptural object.",
    exampleLabel: "Hand-thrown stoneware carafe",
    prompt:
      "Minimalist lookbook photograph of a speckled stoneware pour-over carafe and two small cups on dark walnut, gentle window backlighting highlighting rising warmth and ceramic glaze texture.",
  },
  {
    id: "creative-experimentation",
    title: "Light studies",
    description: "Bend sunlight through fluted glass.",
    exampleLabel: "Sculpted glass in colored shadow",
    prompt:
      "Minimalist studio still life of a fluted clear glass block casting crisp geometric refractions across warm parchment paper under a single low angled sunlight beam.",
  },
];

export interface ModelEndpointInfo {
  id: string;
  liveVerified: boolean;
  verificationNote: string;
}

const LIVE_VERIFIED_SET = new Set<string>([
  "fal-ai/flux/schnell",
  "google/nano-banana-2.1/edit",
]);

function toModelInfo(id: string): ModelEndpointInfo {
  const verified = LIVE_VERIFIED_SET.has(id);
  return {
    id,
    liveVerified: verified,
    verificationNote:
      id === "fal-ai/flux/schnell"
        ? "Verified in live tests (initial generation)"
        : id === "google/nano-banana-2.1/edit"
          ? "Verified in live test (follow-up edit)"
          : "Permitted endpoint · not yet live-verified",
  };
}

export const MODEL_GROUPS = [
  {
    id: "text-to-image",
    title: "Text-to-image",
    description: "Initial image creation from natural-language creative briefs.",
    models: ALLOWED_TEXT_TO_IMAGE_MODELS.map(toModelInfo),
  },
  {
    id: "image-editing",
    title: "Image editing",
    description: "Conversational follow-up refinements anchored to an earlier owned take.",
    models: ALLOWED_IMAGE_EDIT_MODELS.map(toModelInfo),
  },
] as const;

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: "what-is-unrendered",
    question: "What is unrendered?",
    answer:
      "unrendered. is a conversational studio for creating and editing images. Describe an idea, review the plan and refine the result in the same conversation.",
  },
  {
    id: "prompt-engineering",
    question: "How do I write my first prompt?",
    answer:
      "Describe what you want to see in plain language. Try “a blue ceramic mug on oak in soft morning light” or start with one of the example prompts.",
  },
  {
    id: "refine-after-generating",
    question: "Can I edit a finished image?",
    answer:
      "Yes. Select a take and describe your changes in the same conversation. You can adjust the lighting, move a prop or try a different composition.",
  },
  {
    id: "why-approval",
    question: "Why do I need to approve a generation?",
    answer:
      "Live generation uses credits. Before you approve, you can review the action, model and estimated cost when available. Approval does not set an account spending limit.",
  },
  {
    id: "revisit-earlier-takes",
    question: "Can I revisit earlier takes?",
    answer:
      "Yes. Select any completed take in your active session to view it full size. Takes are not saved to a cross-device library.",
  },
  {
    id: "generate-videos",
    question: "Can I generate videos?",
    answer:
      "Not yet. The motion clips are examples from Pexels. Video generation is planned for V2.",
  },
  {
    id: "operation-fails",
    question: "What if generation fails?",
    answer:
      "Check the error message for the next step. Completed and partial images stay in the conversation. If the studio cannot recover a request, it asks before starting again.",
  },
];
