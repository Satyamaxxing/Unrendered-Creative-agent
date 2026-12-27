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
    title: "Product imagery",
    description:
      "Stage everyday objects on natural stone, timber, or linen with crisp directional light.",
    exampleLabel: "Matte ceramic mug on pale oak",
    prompt:
      "Photorealistic product photograph of a matte slate-blue ceramic mug resting on a pale oak table, soft morning window light casting a gentle diagonal shadow, clean plaster backdrop.",
  },
  {
    id: "brand-campaigns",
    title: "Brand campaign concepts",
    description:
      "Explore launch compositions and tactile prop styling before booking a physical studio shoot.",
    exampleLabel: "Amber botanical bottle on linen",
    prompt:
      "Editorial brand campaign concept featuring an amber glass serum bottle on crinkled unbleached linen with a single eucalyptus stem, diffused overcast window daylight, generous negative space.",
  },
  {
    id: "social-visuals",
    title: "Social media visuals",
    description:
      "Draft cohesive visual hooks and refine mood or framing through a couple of follow-up turns.",
    exampleLabel: "Morning iced espresso flat lay",
    prompt:
      "Bright editorial overhead photograph of a ribbed glass iced espresso beside a ceramic coaster on sunlit limestone, crisp morning shadows, calm minimal palette suitable for a social post.",
  },
  {
    id: "interior-architecture",
    title: "Interior & architectural concepts",
    description:
      "Test material pairings, daylight angles, and quiet room corners as visual ideation prompts.",
    exampleLabel: "Plaster alcove with oak bench",
    prompt:
      "Architectural interior concept photograph of a warm lime-plaster alcove with a sculpted solid oak bench and a tall stoneware vessel, dappled afternoon sunlight through sheer curtains.",
  },
  {
    id: "editorial-imagery",
    title: "Editorial imagery",
    description:
      "Build magazine-paced still lifes and lookbook vignettes with deliberate negative space.",
    exampleLabel: "Hand-thrown stoneware carafe",
    prompt:
      "Minimalist lookbook photograph of a speckled stoneware pour-over carafe and two small cups on dark walnut, gentle window backlighting highlighting rising warmth and ceramic glaze texture.",
  },
  {
    id: "creative-experimentation",
    title: "Creative experimentation",
    description:
      "Iterate quickly on unexpected lighting shifts, surfaces, or compositions in one thread.",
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

export interface ControlPillar {
  title: string;
  description: string;
}

export const CONTROL_PILLARS: readonly ControlPillar[] = [
  {
    title: "Natural-language creative briefs",
    description:
      "Start with a plain description of mood, light, or subject instead of memorizing model flags or token weights.",
  },
  {
    title: "Conversational image refinement",
    description:
      "Follow up in the same conversation thread while referencing the specific owned take you want to evolve.",
  },
  {
    title: "Human-in-the-loop approval",
    description:
      "Live mode enforces review before generating, letting you inspect the proposed model name against the permitted set before approving.",
  },
  {
    title: "Preserved previous takes",
    description:
      "Earlier usable artifacts stay intact during refinement so you can compare revisions and return to an earlier result.",
  },
  {
    title: "Honest operation states",
    description:
      "Progress reflects actual lifecycle snapshots — no invented percentages, estimated countdowns, or simulated tool calls.",
  },
  {
    title: "Safe error recovery",
    description:
      "Idempotency keys, partial-result retention, and explicit retry actions protect against accidental duplicate submissions.",
  },
];

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: "what-is-unrendered",
    question: "What is unrendered.?",
    answer:
      "unrendered. is an image-first conversational creative studio built on the official fal Agent SDK. It helps creators move from a plain-language visual brief to reviewed image generation and follow-up refinement in one calm workspace.",
  },
  {
    id: "prompt-engineering",
    question: "Do I need to know prompt engineering?",
    answer:
      "No. Describe the subject, setting, or lighting the way you would brief a photographer. Starter prompts and framing chips simply give you an editable head start, and the agent can ask clarifying questions when helpful.",
  },
  {
    id: "refine-after-generating",
    question: "Can I refine an image after generating it?",
    answer:
      "Yes. After an image completes, send a follow-up instruction in the workspace. It stays inside the same conversation context and references your selected owned artifact so you can tweak props, lighting, or composition.",
  },
  {
    id: "why-approval",
    question: "Why does the agent ask for approval?",
    answer:
      "Media generation consumes provider credits. Live mode enforces review before generating so you can inspect the proposed operation, endpoint model name, and available estimated cost before deciding to approve or decline. Note that approval checks are guardrails rather than guaranteed account-level spend caps.",
  },
  {
    id: "revisit-earlier-takes",
    question: "Can I revisit earlier takes?",
    answer:
      "Yes, within your active session. Every completed image generated in the conversation stays selectable in the take strip alongside its metadata and full-size preview. Cross-device persistent library storage is not part of the current version.",
  },
  {
    id: "generate-videos",
    question: "Does the studio currently generate videos?",
    answer:
      "No. The current version is focused exclusively on still images and conversational image refinement. Video workflows, audio, 3D generation, and reference file uploads are intentionally deferred to future iterations.",
  },
  {
    id: "operation-fails",
    question: "What happens if an operation fails?",
    answer:
      "Errors surface clearly without falsely reporting success. Any previously completed or partial image artifacts remain preserved, and interrupted submissions reuse their original idempotency key for safe retry. If server recovery state is unavailable after an unrecoverable reset, the app pauses and requires deliberate action before starting again.",
  },
];
