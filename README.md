# unrendered. — GoStudio.ai Conversational Creative Studio

*Everything begins with imagination.* · **Imagined by you. Rendered by AI.**

- **Live Preview (Reviewer Login Required):** **`https://unrendered-lac.vercel.app`** *(Vercel Hobby · Upstash Redis Free · `FAL_AGENT_MODE=live`; request reviewer credentials from the candidate)*
- **Git Repository:** `https://github.com/Satyamaxxing/Unrendered-Creative-agent` *(currently `PRIVATE` — make public or invite reviewers before sharing)*
- **Docs:** One-page write-up: [`WRITEUP.md`](WRITEUP.md) · Decisions: [`DECISIONS.md`](DECISIONS.md) · Progress: [`PROGRESS.md`](PROGRESS.md) · Stock video provenance: [`MOTION-ASSETS.md`](MOTION-ASSETS.md)

> **Honest Verification Status:** Built and verified in **mock mode** (`12` test files / `59` automated tests, `20/20` offline SDK checks, real-browser desktop/mobile checks, `₹0` personal spend). Real **Upstash Redis Free** state verified (`10/10` Lua/REST checks + `9/9` two-instance `next start` checks + hosted `up_live_*` connectivity). Real **fal Agent API** 2-turn generation verified locally in Phases 4B + 4D (`fal-ai/flux/schnell` `$0.003` → `google/nano-banana-2.1/edit` `$0.045769919`, same `conversationId`, approval gates honored, lightbox verified, cross-session `404`). **No hosted generation call has been executed yet** on Vercel (to preserve test credits). **The provided GoStudio fal test key expires January 2, 2027** — live generations after expiry will fail closed with an auth error (never falling back to mock output). **Live clarification forms, live error payloads, provider-side non-permitted model blocking, and post-fix live D16 two-message re-render remain unverified.**

## Version 1 Features (Implemented)
- **Immersive editorial welcome & prefill-only starter studio (`unrendered.`):** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, self-hosted `Fraunces` / `Inter` / `IBM Plex Mono`, light-theme WebGL `ParticleAgent` with static SVG fallback and reduced-motion support. Starter cards and gallery references populate editable prompts (never auto-submit); framing chips explicitly append a preference without promising exact dimensions. Static landing sections clearly distinguish **illustrative prompt references** (`public/starters/*.webp`, `public/showcase/{interior-desk-study,editorial-dusk-lamp}.webp`, `public/images/unrendered-hero-artwork.webp`) and **independent Pexels motion clips** ([`MOTION-ASSETS.md`](MOTION-ASSETS.md)) from the **verified Phase 4D live outputs** (`public/showcase/ceramic-mug-take-{1,2}.webp`).
- **Server-only `@fal-ai/client@1.11.0-alpha.4` Agent SDK adapter:** Fail-closed `mock` / `live` boundary (`mock` default locally; `live` configured on Vercel with `FAL_KEY` secret).
- **Multi-turn conversational refinement (unified warm-parchment workspace):** Follow-ups pass `conversationId` and owned `artifactRef` IDs; gallery matte stage preserves earlier takes, supports lightbox preview (`Escape` closes), and offers truthful `Download` / `Open image` fallbacks (defensive `<video controls>` support included). Live active workspace omits the redundant mode badge (`Studio Mode` popover remains on the homepage); mock mode always displays `"Demo mode · Simulated output · No credits used"`.
- **Honest progress & human-in-the-loop controls:** Create-and-poll lifecycle shows real statuses (`Submitting`, `Queued`, `Generating`, `Waiting for input`, `Completed`, `Failed`, `Incomplete`) with an indeterminate bar and reported activities only (no invented `%`, ETA, dimensions, or unsupported `Stop` button). Native clarification & approval forms render from `response.pendingInputs`; live approvals resolve `target.item_id` → `fal.operation.name`, show SDK-reported estimated/reserved cost when available, and block missing/non-permitted models while always allowing declines.
- **Reliability, recovery & duplicate-spend protection:** Namespaced idempotency keys (`gs:{op}:{sha256(session)[:16]}:{sha256(key)[:32]}`), atomic reservations with concurrent coalescing and distributed `in_flight` wait/CAS recovery, `pendingSubmission` saved-answer retry, partial-failure artifact retention, and `409 RECOVERY_UNAVAILABLE` reset detection (`x-store-instance-id`).
- **Reviewer auth & credit protection:** Production-enforced login gate (`/login`), constant-time credential check, domain-separated `HttpOnly`/`SameSite=Lax`/`Secure` HMAC cookies (`8h` expiry), logout clearing both cookies, direct `401` protection on all 4 studio API routes, and atomic Upstash Redis rate limits for login & **new** generation creates.

## Version 2 Roadmap (Deferred, Priority Order)
1. **Image, video & URL reference uploads** — Lets SMBs edit their actual product photos and match brand references instead of starting from text alone.
2. **Dedicated video generation workflows (with cost-confirm gate)** — Lets creators animate approved stills into ads and reels while warning about higher per-run video costs.
3. **Cross-device conversation history & user authentication** — Lets returning users safely access past chats and generated assets from any device.
4. **Reusable creative skills / studio presets** — Lets repeat users apply saved brand style recipes (lighting, mood, framing) in one click.
5. **Model & aspect-ratio preference controls** — Lets power users tune speed, quality, and framing without cluttering the default flow.
6. **Plan preview/editing, cancellation route & SSE snapshot streaming** — Lets users inspect or cancel multi-step plans before spending credits and receive instant push updates.
7. **Dynamic OpenUI forms** — Supports richer generated forms beyond standard clarifications and approvals.
8. **Audio & 3D generation** — Expands the studio to voiceovers, music beds, and product turntables once visual workflows are proven.
9. **Multi-tenant production infrastructure (DB, hard spend quotas, CSP tuning, durable object storage)** — Enables safe public deployment beyond a single-reviewer preview.

## Architecture & Engineering Trade-Offs
- **Create-and-poll (`~1.2s`) over SSE:** fal Agent yields atomic full snapshots (not token deltas), so polling simplifies refresh recovery and avoids long-lived stream timeouts at the cost of `~1s` update latency.
- **Explicit DTO normalization (`toResponseDto`):** `@fal-ai/client@1.11.0-alpha.4` defines `output_text`, `artifacts`, `final_artifacts`, and `pending_inputs` as non-enumerable getters dropped by `JSON.stringify()`. `dto.ts` reads every getter explicitly; `extractAssistantMessages()` renders individual `dto.output` message items so separate messages are never glued together (fixing the live SDK `output_text` quirk observed in Phase 4D).
- **Zero-dependency Upstash Redis REST adapter (`SharedStateStore`):** Retains in-memory adapters for offline dev/Vitest while running atomic Lua `EVAL` scripts (`NEW`/`EXISTING`/`CONFLICT`, conditional `releaseRejected`, stale `in_flight` CAS, rate limits) and Redis `SET` ownership pipelines on Vercel Hobby. Mode namespaces (`unrendered:mock:*` vs `unrendered:live:*`) isolate mock and live state; hosted environments fail closed (`503 STORAGE_UNAVAILABLE`) with zero silent in-memory fallback.
- **Exact SDK pin (`1.11.0-alpha.4`):** Only `@fal-ai/client@1.11.0-alpha.4` exports the `agent` namespace (`1.11.0` latest and `1.11.0-alpha.6` do not).
- **Steering vs. hard allowlist:** `preferredModels` steers model choice rather than enforcing a hard multi-model provider allowlist, so `verifyLiveApprovalModel()` independently checks `fal.operation.name` against GoStudio's 6 permitted models before live `approve` (never blocking declines). `safetyCapUsd`, `reviewBeforeGenerating`, and rate limits are **not** guaranteed hard financial spend caps.
- **Honesty over prototype fidelity:** Removed Stitch prototype values not backed by SDK data (`65%`, `~6s left`, `1600×1200`, lamp-specific chips, and `Stop` since `/cancel` is deferred).

## Setup & Running Locally
Requirements: **Node.js `>=22.22.0`** (tested on Node `v26.13.1`, npm `11.20.0`).

```bash
npm install
cp .env.example .env.local   # Windows PowerShell: Copy-Item .env.example .env.local
npm run dev                  # Mock mode by default (no credentials or Upstash needed)
```
Open `http://localhost:3000`. Header shows `"Demo mode · Simulated output · No credits used"` with a mock-only scenario selector (hidden in live mode).

For local production builds (`NODE_ENV=production`), reviewer auth is always enforced and Upstash Redis is required unless `ALLOW_IN_MEMORY_STATE=true` is explicitly set (forbidden on Vercel):
```bash
npm run build
SESSION_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))")" \
REVIEWER_USERNAME="reviewer" \
REVIEWER_PASSWORD="replace-with-12-plus-char-password" \
ALLOW_IN_MEMORY_STATE=true \
npm run start
```

## Environment Variables
Full template: [`.env.example`](.env.example). Never commit `.env.local` or real secrets.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `FAL_AGENT_MODE` | No | `mock` | `"mock"` or `"live"`. Unknown values fail closed (`500 INVALID_CONFIG`). |
| `FAL_KEY` | Live only | — | Server-only fal API key (Vercel Secret in prod). Alt: `FAL_KEY_ID` + `FAL_KEY_SECRET`. |
| `FAL_AGENT_TIMEOUT_MS` | No | `30000` | Local request deadline (`1000..120000` ms). Does **not** cancel server execution. |
| `FAL_AGENT_PREFERRED_IMAGE_MODEL` | No | `fal-ai/flux/schnell` | Validated against the 4 permitted text-to-image IDs (steering preference only). |
| `SESSION_SECRET` | Prod / Auth | Dev CSPRNG | HMAC secret (`>=32` chars) for domain-separated auth & ownership cookies. |
| `REVIEWER_AUTH_ENABLED` | No | `true` (prod) / `false` (dev) | Cannot be `"false"` in production. |
| `REVIEWER_USERNAME` | Prod / Auth | — | Reviewer sign-in username (constant-time comparison). |
| `REVIEWER_PASSWORD` | Prod / Auth | — | Reviewer password (`>=12` chars in prod); rotating invalidates active cookies. |
| `UPSTASH_REDIS_REST_URL` | Vercel / Prod | — | HTTPS REST endpoint for Upstash Redis Free shared state. |
| `UPSTASH_REDIS_REST_TOKEN` | Vercel / Prod | — | Upstash REST Bearer token (server-only Vercel Secret). |
| `ALLOW_IN_MEMORY_STATE` | Local prod only | `false` | Offline opt-in for local `next start` only; **forbidden on Vercel**. |
| `RATE_LIMIT_GENERATIONS_PER_HOUR` | No | `12` | Per-session limit for **new** creates (replays bypass); not a hard spend cap. |
| `RATE_LIMIT_GLOBAL_GENERATIONS_PER_HOUR` | No | `25` | Cluster-wide limit for **new** creates; not a hard spend cap. |

## API Routes
- `GET /api/health` — Minimal unauthenticated liveness probe (`{ "status": "ok" }`, `Cache-Control: no-store`).
- `POST /api/auth/login` — Same-origin check, shared login rate limits (`429` + `Retry-After`), constant-time verify, issues `unrendered_auth` (`HttpOnly`, `SameSite=Lax`, `Secure`, `8h`).
- `POST /api/auth/logout` — Same-origin check, clears `unrendered_auth` and `gostudio_agent_sid`.
- `POST /api/session` — *(Auth-gated in prod)* Issues/recovers `gostudio_agent_sid`; returns mode, SDK version, `credentialsConfigured`, `liveVerified`, and Redis-backed `storeInstanceId`.
- `POST /api/responses` — *(Auth-gated in prod)* Validates input (`<=32 KiB`), checks same-origin & shared ownership, reserves atomic Lua idempotency key, coordinates concurrent duplicates, and applies generation rate limits to new creates only.
- `GET /api/responses/[id]` — *(Auth-gated in prod)* Polls owned response snapshot (`Cache-Control: no-store`) and registers artifact ownership.
- `POST /api/responses/[id]/answer` — *(Auth-gated in prod)* Validates strictly against current `pendingInputs` (or `pendingSubmission` replay), enforces `verifyLiveApprovalModel()` before live `approve`, never auto-approves.

## Hosting & Verification Summary
- **Deployment:** Vercel Hobby (`$0`, personal/non-commercial, `vercel.json` `regions: ["bom1"]`, route-level `maxDuration: 60` / `30`, Node `26.x` auto-selected via `engines.node: ">=22.22.0"`) + Upstash Redis Free (`$0`, no card, `500K` commands/mo, `250 MB`). Earlier Render blueprint (`render.yaml`) removed.
- **Verification commands:** `npm run verify:sdk` (`20/20`) · `npm run typecheck` (`0`) · `npm run lint` (`0` errors / `0` warnings) · `npm test` (`12` files / `59` tests, mock-isolated) · `npm run build` (`0` on Vercel production; see audit note if a local dev server locks `.next`).

| Area | Status | Evidence |
| --- | --- | --- |
| SDK exports (`@fal-ai/client@1.11.0-alpha.4`) | Offline-verified | `npm run verify:sdk` (`20/20`) |
| Unit, API, auth, rate-limit, header, approval-card, distributed Redis tests | Mock-verified | `npm test` (`12` files, `59/59`, `0` fal calls) |
| Local browser E2E (desktop & mobile) | Mock-verified | Welcome, progress, refine, clarify, approve/decline, retry, partial failure, reload, keyboard |
| Real Upstash Redis Free (2-instance `next start`) | Live-verified (mock) | Median `PING` `50.9 ms`; `10/10` Lua + `9/9` HTTP checks |
| Real fal Agent API (2-turn `flux/schnell` → `nano-banana-2.1/edit`) | Live-verified (local) | Phases 4B + 4D: approval gates, `Take 1`/`2` switch, lightbox, `404` isolation, settled `$0.051769919` total |
| Hosted Vercel live deployment (`unrendered-lac.vercel.app`) | Live-configured | `11/11` zero-credit checks (`up_live_*`, `credentialsConfigured: true`, `401` unauth, `Secure` cookies, `106.7 ms` session init); no hosted generation run yet |
| Live clarify, live errors, key-level model block, post-fix D16 live view | Unverified | Deferred to preserve GoStudio test credits |
