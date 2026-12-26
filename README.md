# unrendered. — GoStudio.ai Conversational Creative Studio

*Everything begins with imagination.* · **Imagined by you. Rendered by AI.**

> **Honest Status:** End-to-end product workflow is built and verified in **mock mode** (`52` automated tests + real-browser checks at desktop and mobile widths, `₹0` personal spend). **Phase 4B + Phase 4D verified real live generation and multi-turn conversational image refinement** using GoStudio's supplied test credits: Turn 1 (`fal-ai/flux/schnell`, settled `$0.003`), Turn 2 (`google/nano-banana-2.1/edit`, settled `$0.045769919`, same `conversationId`), approval gates honored on both turns, `Take 1` preserved alongside `Take 2`, lightbox verified, and cross-session `404` confirmed. **Live clarification forms, live error payloads, and key-level execution allowlisting for non-permitted models remain unverified.**

One-page write-up: [`WRITEUP.md`](WRITEUP.md) · Decisions: [`DECISIONS.md`](DECISIONS.md) · Progress: [`PROGRESS.md`](PROGRESS.md)

## Version 1 Scope (Implemented — Mock-Verified & 2-Turn Live-Verified)
- **Conversational creative image studio (`unrendered.`)** using Next.js App Router, React, TypeScript, Tailwind CSS v4, and self-hosted `Fraunces` / `Inter` / `IBM Plex Mono` fonts.
- **Server-side `@fal-ai/client@1.11.0-alpha.4` Agent SDK adapter** behind a fail-closed `mock` / `live` boundary (`mock` enabled by default).
- **Welcome & prefill-only starter directions** (product-editorial and brand-campaign prompts using supplied reference imagery) plus toggleable framing-preference chips.
- **Prompt-to-image lifecycle with inline artifact preview** (defensive `<video controls>` support if video media is returned), full-size lightbox (`Escape` to close), and truthful `Download` / `Open image` fallback.
- **Multi-turn refinement** preserving `conversationId` and referencing owned `artifactRef` IDs, with earlier takes retained on the studio stage.
- **Honest generation progress** (`Submitting`, `Queued`, `Generating`, `Waiting for input`, `Completed`, `Failed`, `Incomplete`) via create-and-poll using an indeterminate progress bar (no invented `%`, ETA, dimensions, or unsupported `Stop` button).
- **Native clarification & approval forms** driven dynamically by `response.pendingInputs` (resolving opaque `target.item_id` values to `fal.operation.name` and blocking unverified or non-permitted live models at approval while always allowing declines), including `pendingSubmission` saved-answer retry.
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
| DTO normalization, errors, validation, ownership, idempotency, UI logic, reviewer auth, rate limits & distributed Redis state | **Mock-verified** | `npm test` (`10` files, `53` tests, `0` fal network calls) |
| Real Upstash Redis Free integration (2-instance `next start`, Lua `EVAL`, mode isolation, restart recovery, fail-closed `503`) | **Live-verified (mock mode)** | Median `PING` `50.9 ms` (`35–80 ms` warm); `10/10` Lua/REST checks + `9/9` two-instance HTTP checks (`₹0` spend) |
| Browser E2E (welcome, progress, refinement, clarify, approve/reject, retry, partial failure, reload, mobile, keyboard) | **Mock-verified** | Production build on `127.0.0.1` (`0` console/page errors); re-verified after `unrendered.` rebrand & approval card updates |
| Real fal Agent API — 2-turn conversational workflow (`fal-ai/flux/schnell` → `google/nano-banana-2.1/edit`) + approval gates | **Live-verified (Phase 4B + 4D)** | Same `conversationId`, `Take 1`/`Take 2` switching & lightbox confirmed, cross-session GET `404`; Phase 4D settled `$0.048769919` (`$0.003` + `$0.045769919`), prior Phase 4B Turn 1 settled `$0.003` (`₹0` personal spend) |
| Live clarification forms, live error payloads & provider-side non-permitted model blocking | **Unverified** | Stopped after Turn 2 to preserve GoStudio's test credits (key expires Jan 2, 2027) |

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
`SESSION_SECRET` (`>=32` chars), `REVIEWER_USERNAME`, and `REVIEWER_PASSWORD` (`>=12` chars) are **required** when running `next start` (`NODE_ENV=production`). Reviewer auth is automatically enforced in production and cannot be disabled.
```bash
npm run build

# macOS / Linux:
SESSION_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))")" \
REVIEWER_USERNAME="reviewer" \
REVIEWER_PASSWORD="replace-with-12-plus-char-password" \
npm run start

# Windows PowerShell:
# $env:SESSION_SECRET = node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
# $env:REVIEWER_USERNAME = "reviewer"
# $env:REVIEWER_PASSWORD = "replace-with-12-plus-char-password"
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
| `SESSION_SECRET` | Prod / Auth | Ephemeral dev CSPRNG | HMAC secret (`>=32` chars) for domain-separated `HttpOnly` reviewer auth & session ownership cookies. |
| `REVIEWER_AUTH_ENABLED` | No | `true` in prod, `false` in dev | Set `"true"` to test the login gate in `npm run dev`. Cannot be `"false"` when `NODE_ENV=production`. |
| `REVIEWER_USERNAME` | Prod / Auth | — | Assigned reviewer login username (compared in constant time via SHA-256 + `timingSafeEqual`). |
| `REVIEWER_PASSWORD` | Prod / Auth | — | Assigned reviewer password (`>=12` chars in production). Rotating invalidates active auth cookies immediately. |
| `UPSTASH_REDIS_REST_URL` | Vercel / Prod | — | Upstash Redis Free REST HTTPS endpoint for shared ownership, idempotency, rate limits, and mock state. |
| `UPSTASH_REDIS_REST_TOKEN` | Vercel / Prod | — | Upstash Redis REST Bearer token (server-only; never commit). |
| `ALLOW_IN_MEMORY_STATE` | Local prod only | `false` | Optional offline opt-in for local `next start` smoke checks without Redis. **Forbidden on Vercel** (`500 INVALID_CONFIG`). |
| `RATE_LIMIT_GENERATIONS_PER_HOUR` | No | `12` | Per-session limit for **new** `POST /api/responses` requests (replays bypass). Shared via Upstash when configured; **not** a guaranteed spend cap. |
| `RATE_LIMIT_GLOBAL_GENERATIONS_PER_HOUR` | No | `25` | Process/cluster-wide limit for **new** `POST /api/responses` requests. Shared via Upstash when configured; **not** a guaranteed spend cap. |

## API Routes
- `GET /api/health` — Minimal unauthenticated liveness check (`{ "status": "ok" }`, `Cache-Control: no-store`). Discloses zero config or secret status.
- `POST /api/auth/login` — Same-origin check, per-IP/global login rate limiting (`429` + `Retry-After`), constant-time credential verification, issues signed `HttpOnly`, `SameSite=Lax` cookie `unrendered_auth` (`Secure` on HTTPS, 8-hour expiry).
- `POST /api/auth/logout` — Same-origin check, clears both `unrendered_auth` and `gostudio_agent_sid` cookies.
- `POST /api/session` — *(Auth-gated in prod)* Initializes or recovers signed `gostudio_agent_sid` cookie; returns `{ session: { initialized, recovered, storeInstanceId }, mode, sdkVersion, credentialsConfigured, liveVerified }`.
- `POST /api/responses` — *(Auth-gated in prod)* Validates input (`<=32 KiB`), enforces same-origin & shared ownership of `conversationId` / `artifactRef`, reserves a namespaced idempotency key atomically (Lua `EVAL` in Upstash Redis), coordinates concurrent duplicates across serverless instances, and applies shared generation limits only to genuinely new creates.
- `GET /api/responses/[id]` — *(Auth-gated in prod)* Polls an owned response snapshot (`Cache-Control: no-store`) and registers newly observed artifact ownership in shared storage.
- `POST /api/responses/[id]/answer` — *(Auth-gated in prod)* Validates answers strictly against current `pendingInputs` (or `pendingSubmission` exact-key replay), enforces `verifyLiveApprovalModel()` before live `approve`, and never auto-approves.

Send `x-store-instance-id` on API calls so Redis flushes/resets return `409 RECOVERY_UNAVAILABLE` rather than re-submitting potentially billable work.

## Vercel Hobby + Upstash Redis Free Deployment (Live Mode Configured)
Hosted URL: **`https://unrendered-lac.vercel.app`** (project `unrendered`, Hobby plan, region `bom1`, **not** `unrendered.vercel.app`). Configured via [`vercel.json`](vercel.json) (`regions: ["bom1"]`) and App Router `export const maxDuration` (`60` for response routes, `30` for session/login). The earlier Render configuration (`render.yaml`) has been removed.
- Switched to **`FAL_AGENT_MODE=live`** with GoStudio's `FAL_KEY` stored as a Vercel Secret (`ALLOW_IN_MEMORY_STATE` unset).
- Zero-credit hosted checks verified `mode: "live"`, `credentialsConfigured: true`, isolated `up_live_*` Upstash Redis connectivity (`106.7 ms` session init), `HttpOnly`/`SameSite=Lax`/`Secure` cookies, reviewer auth (`401` on all unauth APIs), `live` rejecting mock response IDs (`404`), and logout (`Max-Age=0` + `401`). *(No hosted generation request was executed during switchover to preserve credits; real 2-turn live generation was verified locally in Phases 4B + 4D.)*

**Free-tier limits (verified against official docs):**
- **Vercel Hobby** (`$0`, no card, **personal / non-commercial use only**): Fluid Compute serverless functions allow up to `300s` `maxDuration` (`60s` configured here, above the `30s` `FAL_AGENT_TIMEOUT_MS`).
- **Upstash Redis Free** (`$0`, no card required): `500,000` commands/month, `250 MB` storage, `10 GB/month` bandwidth, HTTPS REST API with Lua `EVAL` support.

**Upstash + Vercel setup steps (when ready to deploy):**
1. Sign up at [upstash.com](https://upstash.com) on the **Free** plan (do **not** enter a card or select Pay-As-You-Go).
2. Create one Redis database (**Free** plan, region closest to your Vercel deployment, e.g. `ap-southeast-1` Singapore / `ap-south-1` Mumbai if available).
3. Copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` from the database's **REST API** tab (keep them strictly secret; never commit them).
4. In Vercel (Hobby plan, **no Pro trial / no card**), import the private `Satyamaxxing/gostudio-creative-agent` repository (`main`, Node.js `22.x`).
5. Add environment variables in Vercel Project Settings (`Production`): `FAL_AGENT_MODE` (`mock` first, then `live`), `FAL_KEY` (leave empty during mock check), `SESSION_SECRET` (`>=32` random chars), `REVIEWER_USERNAME`, `REVIEWER_PASSWORD` (`>=12` chars), `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`.
6. Deploy, verify `GET /api/health` → `200`, `GET /` → `307 /login`, unauth APIs → `401`, HTTPS `Set-Cookie` has `HttpOnly`, `SameSite=Lax`, `Secure`, then sign in and test mock generation + refinement before switching to live mode.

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
- **Live safeguards:** Live mode enforces `reviewBeforeGenerating: true` and `preferredModels["text-to-image"]` server-side per request (`fal-ai/flux/schnell` default) without mutating global account preferences. `preferredModels` is a **steering preference, not a hard execution-time provider allowlist**, so `POST /api/responses/[id]/answer` also runs `verifyLiveApprovalModel()` to match the pending approval's `target.item_id` to its `fal.operation.name` and block live `approve` if missing (`409 APPROVAL_MODEL_UNVERIFIED`) or outside GoStudio's 6 permitted models (`403 MODEL_NOT_PERMITTED`), while never blocking declines. `safetyCapUsd` and `reviewBeforeGenerating` remain approval prompts rather than guaranteed hard financial limits.
- **Live UX handling (Phase 4C + 4D):** `@fal-ai/client@1.11.0-alpha.4`'s `output_text` getter concatenates multiple assistant `message` items with no separator (`"light.Your edited"`), so `extractAssistantMessages()` renders each `dto.output` message separately (falling back to `outputText` only when empty). Pre-approval notes are labeled `"Creative agent · pre-approval note"`, adding the green completion caption only when fal did not emit a follow-up message (Turn 1) and leaving Turn 2's post-approval review cleanly labeled `"Creative agent"`. `ApprovalCard` displays the resolved model/operation name rather than opaque `target.item_id` strings, and the live header badge reads `"Live mode · fal Agent"`.
- **Local-first & hosted limits:** Local dev/tests default to single-process in-memory maps; hosted deployments on Vercel Hobby require Upstash Redis Free for shared state (`503 STORAGE_UNAVAILABLE` if missing/unreachable, never silently falls back). Public multi-tenant production would still require real user accounts, CSP tuning, hard billing quotas, and durable object storage.
- **Cancellation route deferred:** `AgentGateway.cancelResponse()` exists in the server adapter, while `POST /api/responses/[id]/cancel` and its `Stop` button are deferred to V2.
