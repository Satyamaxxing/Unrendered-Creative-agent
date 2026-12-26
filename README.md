# Atelier Vesper — GoStudio.ai Conversational Creative Studio

> **Honest Status:** End-to-end product workflow is built and verified in **mock mode** (`40` automated tests + real-browser checks at desktop and mobile widths, `₹0` personal spend). **Phase 4B verified one controlled live Turn 1 image generation** (`fal-ai/flux/schnell`, approval gate honored, real JPEG rendered, `404` cross-session isolation confirmed) using GoStudio's supplied test credits (estimated `$0.003`; settlement pending). **Live multi-turn refinement, live clarifications, and live error payloads remain unverified.**

One-page write-up: [`WRITEUP.md`](WRITEUP.md) · Decisions: [`DECISIONS.md`](DECISIONS.md) · Progress: [`PROGRESS.md`](PROGRESS.md)

## Version 1 Scope (Implemented — Mock-Verified, Live-Unverified)
- **Conversational creative image studio (`Atelier Vesper`)** using Next.js App Router, React, TypeScript, Tailwind CSS v4, and self-hosted `Fraunces` / `Inter` / `IBM Plex Mono` fonts.
- **Server-side `@fal-ai/client@1.11.0-alpha.4` Agent SDK adapter** behind a fail-closed `mock` / `live` boundary (`mock` enabled by default).
- **Welcome & prefill-only starter directions** (product-editorial and brand-campaign prompts using supplied reference imagery) plus toggleable framing-preference chips.
- **Prompt-to-image lifecycle with inline artifact preview** (defensive `<video controls>` support if video media is returned), full-size lightbox (`Escape` to close), and truthful `Download` / `Open image` fallback.
- **Multi-turn refinement** preserving `conversationId` and referencing owned `artifactRef` IDs, with earlier takes retained on the studio stage.
- **Honest generation progress** (`Submitting`, `Queued`, `Generating`, `Waiting for input`, `Completed`, `Failed`, `Incomplete`) via create-and-poll using an indeterminate progress bar (no invented `%`, ETA, dimensions, or unsupported `Stop` button).
- **Native clarification & approval forms** driven dynamically by `response.pendingInputs`, including `pendingSubmission` saved-answer retry.
- **Graceful errors & safe recovery** for lost acknowledgements, network interruptions, partial failures with retained artifacts, insufficient credits, missing credentials, and server restarts (`localStorage` + `x-store-instance-id` → `409 RECOVERY_UNAVAILABLE`).

## Version 2 Scope (Deferred, Priority Order)
1. **Image, video & URL reference uploads** — Lets SMBs edit their actual product photos and match brand references instead of starting from text alone.
2. **Dedicated video generation workflows (with cost-confirm gate)** — Lets creators animate approved stills into ads and reels while warning them about higher per-run video costs.
3. **Cross-device conversation history & user authentication** — Lets returning users safely access past chats and generated assets from any device.
4. **Reusable creative skills / studio presets** — Lets repeat users apply saved brand style recipes (lighting, mood, framing) in one click.
5. **Model & aspect-ratio preference controls** — Lets power users tune speed, quality, and framing without cluttering the default flow for beginners.
6. **Plan preview/editing, cancellation route & SSE snapshot streaming** — Lets users inspect or cancel multi-step plans before spending credits and receive instant push updates.
7. **Dynamic OpenUI forms** — Supports richer generated forms as agent workflows expand beyond standard clarifications and approvals.
8. **Audio & 3D generation** — Expands the studio to voiceovers, music beds, and product turntables once core visual workflows are proven.
9. **Production infrastructure (DB, rate limits, spend quotas, durable storage)** — Enables safe public multi-user deployment with hard cost caps and persistent asset URLs.

## Verification Status (Mock vs. Live)

| Area | Status | Notes |
| --- | --- | --- |
| Installed fal Agent SDK exports (`@fal-ai/client@1.11.0-alpha.4`) | **Offline-verified** | `npm run verify:sdk` (`20/20` boolean checks, zero network calls) |
| DTO normalization, errors, validation, ownership, idempotency, UI logic | **Mock-verified** | `npm test` (`8` files, `39` tests, `0` fal network calls) |
| Browser E2E (welcome, progress, refinement, clarify, approve/reject, retry, partial failure, reload, mobile, keyboard) | **Mock-verified** | Production build on `http://127.0.0.1:3000` (`0` console/page errors) |
| Real fal Agent API — Turn 1 image generation (`fal-ai/flux/schnell`) + approval gate | **Live-verified (1 request)** | `reviewBeforeGenerating: true` honored (`approvalMode: "ask"`), estimated `$0.003` (`pricingSettling: true`), real JPEG rendered, cross-session GET `404` |
| Live multi-turn refinement, clarification forms, error payloads & final billing settlement | **Unverified** | Stopped after Turn 1 per controlled credit budget; GoStudio's key expires Jan 2, 2027 |

## Setup & Running Locally

Requirements: **Node.js `>=22.22.0`** (tested on Node `v26.13.1`, npm `11.20.0`).

### 1. Install dependencies & configure env
```bash
npm install
# macOS / Linux:
cp .env.example .env.local
# Windows PowerShell:
# Copy-Item .env.example .env.local
```

### 2. Run in development (mock mode, zero credentials needed)
```bash
npm run dev
```
Open `http://localhost:3000`. You will see `"Demo mode · Simulated output · No credits used"` in the header and a compact mock-only scenario selector to test clarifications, approvals, saved-answer retries, lost acknowledgements, partial failures, execution failures, and insufficient credits.

### 3. Run the production build locally
`SESSION_SECRET` (at least 32 characters) is **required** when running `next start` (`NODE_ENV=production`).
```bash
npm run build

# macOS / Linux:
SESSION_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))")" npm run start

# Windows PowerShell:
# $env:SESSION_SECRET = node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
# npm run start
```
To run with a **real** fal API key (only with approved credits), set `FAL_AGENT_MODE=live` and `FAL_KEY` in `.env.local` (never commit `.env.local`). Live mode hides all mock-only controls and fails closed (`503 MISSING_CREDENTIALS`) if keys are missing.

## Environment Variables
Defined in [`.env.example`](.env.example):

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `FAL_AGENT_MODE` | No | `mock` | `"mock"` or `"live"`. Any other value fails closed (`500 INVALID_CONFIG`). |
| `FAL_KEY` | Live only | — | Server-only fal API key with Agent permission preset (verify dashboard label). |
| `FAL_KEY_ID` / `FAL_KEY_SECRET` | Live alt. | — | Alternative key pair if `FAL_KEY` is unset (both required). |
| `FAL_AGENT_TIMEOUT_MS` | No | `30000` | Local request deadline in ms (`1000..120000`). Does **not** cancel server execution. |
| `FAL_AGENT_PREFERRED_IMAGE_MODEL` | No | `fal-ai/flux/schnell` | Preferred text-to-image model for live mode (strictly validated against the 4 permitted text-to-image IDs; steering preference only, not a hard multi-model allowlist). |
| `SESSION_SECRET` | Prod only | Ephemeral dev CSPRNG | HMAC secret (`>=32` chars) for signed `HttpOnly` session ownership cookies. |

## API Routes
- `POST /api/session` — Initializes or recovers the signed `HttpOnly`, `SameSite=Lax` session cookie (`Secure` on HTTPS); returns `{ session: { initialized, recovered, storeInstanceId }, mode, sdkVersion, credentialsConfigured, liveVerified }`.
- `POST /api/responses` — Validates input (`<=32 KiB`), enforces same-origin & ownership of `conversationId` / `artifactRef`, reserves a namespaced idempotency key atomically before awaiting the provider, and coalesces concurrent duplicates.
- `GET /api/responses/[id]` — Polls an owned response snapshot (`Cache-Control: no-store`) and registers newly observed artifact ownership.
- `POST /api/responses/[id]/answer` — Validates answers strictly against current `pendingInputs` (or `pendingSubmission` exact-key replay) and never auto-approves.

Send `x-store-instance-id` on API calls so server restarts return `409 RECOVERY_UNAVAILABLE` rather than re-submitting potentially billable work.

## Verification Commands
```bash
npm run verify:sdk   # Offline export check for @fal-ai/client@1.11.0-alpha.4 (zero network calls)
npm run typecheck    # tsc --noEmit
npm run lint         # eslint .
npm test             # vitest run
npm run build        # next build
```

## Key Technical Notes & Limitations
- **Exact SDK pin:** Only `@fal-ai/client@1.11.0-alpha.4` exports the `agent` namespace (`1.11.0` latest and `1.11.0-alpha.6` do not). Keep it pinned exactly.
- **Live safeguards:** Live mode enforces `reviewBeforeGenerating: true` and `preferredModels["text-to-image"]` server-side per request (`fal-ai/flux/schnell` default) without mutating global account preferences. `safetyCapUsd` and `reviewBeforeGenerating` remain approval prompts rather than guaranteed hard financial limits.
- **Known live UX observations (Phase 4B):** After approval completes, fal keeps the pre-approval assistant text in `outputText` (no second message appended), and `ApprovalCard` shows the opaque `target.item_id` rather than resolving `fal.operation.name` (`fal-ai/flux/schnell`).
- **Local-first prototype limits:** Ownership and idempotency stores are single-process in-memory maps (reset on restart); public deployment would require a database/Redis, real auth, rate limits, spend quotas, security headers (`CSP`, `X-Content-Type-Options`, `Referrer-Policy`), and durable asset storage.
- **Cancellation route deferred:** `AgentGateway.cancelResponse()` exists in the server adapter, while `POST /api/responses/[id]/cancel` and its `Stop` button are deferred to V2.
