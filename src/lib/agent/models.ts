/**
 * GoStudio-permitted model IDs shared safely across server and client code.
 * Note: server preferredModels steers generation; it is NOT a hard provider-side execution allowlist.
 * Live approvals separately verify fal.operation.name against this set before sending approve.
 */
export const ALLOWED_TEXT_TO_IMAGE_MODELS = [
  "fal-ai/flux/schnell",
  "fal-ai/flux/dev",
  "google/nano-banana-2.1",
  "openai/gpt-image-2",
] as const;

export const ALLOWED_IMAGE_EDIT_MODELS = [
  "google/nano-banana-2.1/edit",
  "openai/gpt-image-2/edit",
] as const;

export const ALLOWED_GENERATION_MODELS = [
  ...ALLOWED_TEXT_TO_IMAGE_MODELS,
  ...ALLOWED_IMAGE_EDIT_MODELS,
] as const;

export type PermittedTextToImageModel =
  (typeof ALLOWED_TEXT_TO_IMAGE_MODELS)[number];

export type PermittedGenerationModel =
  (typeof ALLOWED_GENERATION_MODELS)[number];

export const DEFAULT_PREFERRED_IMAGE_MODEL: PermittedTextToImageModel =
  "fal-ai/flux/schnell";

export function isPermittedTextToImageModel(
  modelId: string,
): modelId is PermittedTextToImageModel {
  return (ALLOWED_TEXT_TO_IMAGE_MODELS as readonly string[]).includes(
    modelId.trim(),
  );
}

export function isPermittedGenerationModel(
  modelId: string,
): modelId is PermittedGenerationModel {
  return (ALLOWED_GENERATION_MODELS as readonly string[]).includes(
    modelId.trim(),
  );
}
