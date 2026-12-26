# Architecture & Product Decisions

## D1 — Pin `@fal-ai/client` to exact `1.11.0-alpha.4`
- **Context:** Inspecting `src/index.d.ts` on unpkg across `1.11.0-alpha.0`–`1.11.0` showed only `1.11.0-alpha.4` exports `agent`.
- **Decision:** Exact pin `"@fal-ai/client": "1.11.0-alpha.4"` (no caret/tilde) and add `npm run verify:sdk`.
- **Trade-off:** Misses newer non-agent fixes in `1.11.0`, but avoids broken builds until fal ships `agent` in a stable release.

## D2 — Mock Mode by Default, Fail-Closed Live Mode
- **Context:** ₹0 budget constraint; no API keys or credits approved during development.
- **Decision:** `FAL_AGENT_MODE` defaults to `"mock"`. `"live"` must be set explicitly and throws `MISSING_CREDENTIALS` (HTTP `503`) if credentials are absent — never silently falling back to simulated output. Any unknown value throws `INVALID_CONFIG`.
- **Trade-off:** Extra explicit env toggle when going live, preventing accidental charges or misleading fake output.

## D3 — Explicit DTO Serialization (`toResponseDto`)
- **Context:** `@fal-ai/client@1.11.0-alpha.4` attaches `output_text`, `artifacts`, `final_artifacts`, and `pending_inputs` via `Object.defineProperties` (non-enumerable getters).
- **Decision:** Read every derived getter explicitly in `src/lib/agent/dto.ts` and mirror non-enumerable getters in `buildMockResponseView()`.
- **Trade-off:** Small mapping layer, eliminates silent data loss across JSON boundaries.

## D4 — Zero-Dependency TypeScript Validators
- **Context:** Only a handful of strict request schemas are needed in V1.
- **Decision:** Plain TypeScript validators in `src/lib/security/validation.ts` instead of adding schema libraries.
- **Trade-off:** Slightly more explicit code in one file, zero added dependencies to maintain or explain.

## D5 — Bounded In-Memory Session Ownership & Namespaced Idempotency
- **Context:** No database/auth/Redis in V1, yet a single server `FAL_KEY` owns all fal conversations.
- **Decision:** HMAC-SHA256 signed `HttpOnly` session cookies (`timingSafeEqual`), bounded TTL/LRU `SessionOwnershipStore`, and `IdempotencyLedger` using `gs:{operation}:{sha256(sessionId)[:16]}:{sha256(clientKey)[:32]}` (fixed 60 chars, under fal's 200-char limit). Restarts invalidate state and fail safely with `RECOVERY_UNAVAILABLE` (`409`) instead of auto-retrying billable requests.
- **Trade-off:** Single-process only and resets on restart; production requires Postgres/Redis + real auth.

## D6 — Create-and-Poll Over SSE for V1
- **Context:** fal Agent emits complete atomic snapshots (not token deltas).
- **Decision:** Plan V1 around `responses.create()` + `responses.retrieve()` polling (implemented in Phase 2).
- **Trade-off:** ~1s update latency vs simpler refresh recovery and immunity to long-lived stream disconnects.

## D7 — Financial Guardrails Honesty
- **Context:** fal docs explicitly note `safetyCapUsd` requests confirmation and is not a hard spending limit; `reviewBeforeGenerating` may return `403` if unavailable.
- **Decision:** Never rely on fal settings as hard financial caps; prevent duplicate runs via client + server idempotency, keep mock default, and require explicit approval before any live billable test.

## D8 — Pin TypeScript `5.9.3` & ESLint `9.39.5`
- **Context:** `eslint-config-next@16.5.3` declares peer constraints `typescript >=4.8.4 <6.1.0` and `eslint >=9.0.0`, while npm `latest` TypeScript is `7.1.2`.
- **Decision:** Pin compatible `typescript@5.9.3` and `eslint@9.39.5`.

## D9 — Phase 2 Lifecycle Orchestration & Artifact Ownership
- **Context:** HTTP routes need atomic duplicate prevention, safe concurrent replays, cross-session artifact isolation, and snapshot-checked answers without introducing Redis or a database.
- **Decision:** Add a small `src/lib/agent/lifecycle.ts` service plus `src/lib/http/request.ts`, extend `SessionOwnershipStore` with bounded `artifactIds`, reserve `IdempotencyLedger` keys synchronously before awaiting provider calls, coalesce concurrent duplicates on a shared in-flight `Promise`, and release reservations only on definitive pre-acceptance rejections (`400`/`401`/`402`/`403`/`404`/`409`/`503` config). Uncertain submissions and `pending_submission` answers retain their reservation for exact-key retry.
- **Trade-off:** Single-process in-memory coordination only; horizontal scaling requires external storage/locks.

## D10 — Defer Cancel Endpoint in Phase 2
- **Context:** Primary prompt → poll → refine → clarify/approve → recover lifecycle takes priority inside the 40–50 min Phase 2 window.
- **Decision:** Ship the 4 required endpoints only (`POST /api/session`, `POST /api/responses`, `GET /api/responses/[id]`, `POST /api/responses/[id]/answer`). `AgentGateway.cancelResponse()` remains ready if added later.

## D11 — HTTPS-Aware Cookie `Secure` Flag & Cross-Origin Guard
- **Context:** Localhost runs on `http://localhost:3000` (including `next start`), while hosted environments use HTTPS.
- **Decision:** Set `Secure` when `x-forwarded-proto` or `request.nextUrl.protocol` is `https`, always setting `HttpOnly` and `SameSite=Lax`. Reject mutation requests with `Sec-Fetch-Site: cross-site` or mismatched `Origin`.

## D12 — Atelier Vesper UI Translation & Truthfulness Rules (Phase 3; renamed to `unrendered.` in D15)
- **Context:** Approved Google Stitch references included prototype-only elements (`65%`, `~6s left`, `Stop`, `1600×1200`, lamp-specific chips, Tailwind CDN, Material Symbols CDN, and sample generated lamp renders).
- **Decision:** Self-host Fraunces/Inter/IBM Plex Mono via `next/font/google`, use inline SVG icons, copy only the 3 starter card images into `public/starters/`, keep the raw Stitch archive outside the repo, use Tailwind v4 `@theme inline` tokens, and omit all unbacked/invented indicators (no fake `%`, ETA, dimensions, intent tags, or `Stop` button since `/cancel` is deferred). Cross-origin media URLs truthfully offer `Open image` rather than claiming direct download.
- **Trade-off:** Slight visual differences from the Stitch screenshots in progress/metadata areas in exchange for complete truthfulness and zero unsupported controls.

## D13 — Client Polling, Persistence & Safe Retry
- **Context:** Refresh recovery and duplicate prevention must hold on the client without adding external state libraries or a second mock system.
- **Decision:** Pure TS logic in `src/lib/client/studio-logic.ts` + `localStorage` snapshot (`atelier_vesper_studio_v1`, renamed to `unrendered_studio_v1` in Phase 4C) persisting `pendingCreate`/`pendingAnswer` payloads and idempotency keys **before** `POST`. Atomic snapshot replacement ignores stale `sequenceNumber` values, `AbortController` + epoch ref prevents races across resets/unmounts, and `storeInstanceId` mismatches require deliberate user confirmation (`RECOVERY_UNAVAILABLE`) before starting fresh.
- **Trade-off:** `localStorage` is browser-local only (cross-device history remains V2).

## D14 — Server-Enforced Live Safeguards & Test Isolation (Phase 4A/4B)
- **Context:** GoStudio's test key defaulted to `confirmImage: false`, `reviewBeforeGenerating: false`, and `effectivePreferredModels: {}`. The SDK has no strict multi-model allowlist (`AgentGenerationTask` lacks `"image-to-image"`).
- **Decision:** Pin Vitest `test.env` to force `FAL_AGENT_MODE="mock"` and blank credentials regardless of `.env.local` or shell env. Validate `FAL_AGENT_PREFERRED_IMAGE_MODEL` against the 4 permitted text-to-image IDs (`fal-ai/flux/schnell` default) and enforce `reviewBeforeGenerating: true` server-side on every live `responses.create` request without mutating global account preferences.
- **Trade-off:** Adds an approval click before each live generation and does not hard-block `/edit` model choice — mitigated by explicit human review at the approval checkpoint.

## D15 — Rebrand to `unrendered.`, Approval Model Gate & Live UX Polish (Phase 4C)
- **Context:** Phase 4B verified one live Turn 1 `fal-ai/flux/schnell` request and surfaced three UX gaps: stale pre-approval assistant text kept after completion, opaque `target.item_id` shown in `ApprovalCard`, and the stale `"Live generation not yet verified"` header badge. Product owner also approved renaming the product from Atelier Vesper to **unrendered.** (`Everything begins with imagination.` / `Imagined by you. Rendered by AI.`) while keeping the Stitch design and GitHub repo name (`gostudio-creative-agent`) unchanged.
- **Decision:** Extract GoStudio's 6 permitted models into `src/lib/agent/models.ts` (zero Node imports, shared by server and client). Add `verifyLiveApprovalModel()` in `src/lib/agent/lifecycle.ts` to match each approval's `target.item_id` to its `fal.operation.name` and reject live `approve` requests when missing/empty (`409 APPROVAL_MODEL_UNVERIFIED`) or non-permitted (`403 MODEL_NOT_PERMITTED`), while never blocking `reject` (declines). Update `ApprovalCard` to display the resolved model/operation and disable live approval when unverified/disallowed; label stale completed pre-approval notes honestly while keeping fal's original text verbatim; change `fal-gateway.ts` `liveVerified` to `true` (`"Live mode · fal Agent"` with tooltip specifying the single Turn 1 smoke test). Rename storage key to `unrendered_studio_v1` and downloads to `unrendered-take-{n}.{ext}`.
- **Trade-off:** `preferredModels` remains a steering preference, not a hard execution-time provider allowlist; if fal omits a matching `fal.operation` entry at approval time, the UI fails closed (blocks approval, allows decline) rather than guessing.

## D16 — Render Individual `dto.output` Assistant Messages (Phase 4D)
- **Context:** During Phase 4D live multi-turn verification (`resp_eu6tookr851nkl7rdon3`, `google/nano-banana-2.1/edit`), fal emitted two separate `message` items (`dcnu1d4regjfje9gkcp0` pre-approval note and `dcnu21kregjevdpgl2i0` post-approval review). `@fal-ai/client@1.11.0-alpha.4`'s `output_text` getter joined them with `""` (`"light.Your edited"`), causing both glued text and a false-positive redundant completion caption on Turn 2.
- **Decision:** Add `extractAssistantMessages()` in `src/lib/client/studio-logic.ts` to render each assistant `message` item from `dto.output` as its own card (falling back to `dto.outputText` only when no `message` items exist). Attach the synthetic `"Update: approved and completed..."` caption only to a stale pre-approval note with no later assistant message (Turn 1), and put the `Ready` badge on the final message only.
- **Trade-off:** Slight extra UI card on turns where fal emits both pre- and post-approval messages, eliminating glued prose and misleading redundant update banners.

## D17 — Reviewer Auth Gate, In-Memory Rate Limits & Render Free Blueprint (Phase 5A)
- **Context:** GoStudio requires a hosted live link with login credentials while keeping test credits protected and personal expenditure at `₹0`. Next.js 16 renames `middleware` to `proxy` and recommends enforcing real auth inside Server Components and Route Handlers rather than relying solely on proxy checks.
- **Decision:** Add zero-dependency reviewer authentication (`src/lib/security/auth.ts`) always enabled when `NODE_ENV=production` (cannot be disabled via `REVIEWER_AUTH_ENABLED=false`; fails closed if `SESSION_SECRET` `<32` chars, `REVIEWER_USERNAME` missing, or `REVIEWER_PASSWORD` `<12` chars). Uses constant-time SHA-256 + `timingSafeEqual` verification, domain-separated HMAC cookies (`unrendered_auth`, `HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS, 8-hour expiry, invalidated immediately on username/password/secret rotation), logout clearing both auth and session cookies, and checks enforced directly in `src/app/page.tsx` and all 4 studio API routes. Add bounded in-memory sliding-window limiters (`src/lib/security/rate-limit.ts`) for login attempts (`15/15m` req, `5/15m` failed per IP, `25/15m` global failures) and **new** non-replayed `POST /api/responses` creates (`12/hr` per session, `25/hr` global, `Retry-After` on `429`). Add minimal `GET /api/health` (`{ status: "ok" }`), basic security headers in `next.config.ts`, and `render.yaml` (`plan: free`, `runtime: node`, `npm ci --include=dev && npm run build`, `npx next start -H 0.0.0.0 -p ${PORT:-10000}`, `autoDeploy: false`).
- **Trade-off:** Render Free spins down after 15 min idle (~1 min cold start) and wipes all in-memory ownership, idempotency, and rate-limit state; `RECOVERY_UNAVAILABLE` prevents accidental double-submissions after restart, while in-memory limits are explicitly **not** a guaranteed spend cap. Production multi-user deployment still requires a database/Redis, CSP tuning, and durable object storage.

## D18 — Migrate Hosting Target to Vercel Hobby + Upstash Redis Free (Supersedes Render in D17)
- **Context:** Owner cancelled Render deployment and approved **Vercel Hobby** (personal, non-commercial, `300s` Fluid Compute `maxDuration`) + **Upstash Redis Free** (`500,000` commands/month, `250 MB`, `10 GB/month`, REST API with Lua `EVAL`, no card required) under strict `₹0` expenditure.
- **Decision:** Remove `render.yaml` and add `vercel.json` (`maxDuration: 60` for `src/app/api/**/*.ts`). Add zero-dependency Upstash REST client (`src/lib/storage/upstash-kv.ts`) and shared state abstraction (`src/lib/storage/state-store.ts`) implementing atomic Lua `EVAL` scripts for idempotency reservations (`NEW` / `EXISTING` / `CONFLICT`), conditional `releaseRejected`, stale `in_flight` CAS claims, and rate-limit counters (`INCR` + `EXPIRE`), plus Redis `SET` pipelines for ownership and optional shared `MockKvAdapter` so mock mode works consistently across serverless instances. Store `unrendered:store_instance_id` in Redis via `SET NX` so normal cold starts recover seamlessly while Redis flushes trigger `409 RECOVERY_UNAVAILABLE`. Update `lifecycle.ts` so a second serverless instance encountering `status === "in_flight"` waits/polls Redis (and claims stale `in_flight` records after `45s`) instead of launching duplicate provider calls. Fail closed on Vercel (`VERCEL=1` / `VERCEL_ENV`) and `NODE_ENV=production` whenever Upstash is missing or unreachable (`503 STORAGE_UNAVAILABLE`), rejecting `ALLOW_IN_MEMORY_STATE=true` on Vercel. Retain in-memory adapters for offline dev and Vitest.
- **Trade-off:** Extra HTTPS hop to Upstash per state call (~5–30ms in same region) and added distributed-wait complexity — completely eliminates process-local state loss, cold-start wipeouts, and cross-lambda duplicate-request races with zero new npm dependencies and `₹0` cost.
- **Phase 5C Update (Mode Namespace Isolation):** Namespaced all Upstash keys by `FAL_AGENT_MODE` (`unrendered:mock:*` vs `unrendered:live:*`, setting `mockKv = null` in live mode and keeping `unrendered:auth:rl:*` login brute-force counters shared across modes). Switching modes automatically changes `storeInstanceId` so mock conversations, artifacts, idempotency keys, and generation counters can never leak into live mode.
