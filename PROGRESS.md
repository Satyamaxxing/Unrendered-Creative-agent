# Progress Log

## Completed — Phase 0 (2026-12-26)
- Verified original Notion assignment, GoStudio careers/homepage, `fal.ai/agent`, `pollo.ai/agent`, and YouTube `EmZKGE_HUyI`.
- Verified `@fal-ai/client@1.11.0-alpha.4` is the sole published version exporting `agent`.
- Documented V1/V2 priorities, ₹0 feasibility, risk register, and architecture.

## Completed — Phase 1 (2026-12-26)
- Initialized minimal Next.js 16.5.3 / React 19.3.1 / Tailwind 4.3.5 / TypeScript 5.9.3 / ESLint 9.39.5 / Vitest 5.1.2 project with lockfile and local Git repo (`main`).
- Added unstyled placeholder `src/app/page.tsx` only (no UI designed or implemented).
- Built server-only SDK adapter boundary (`config.ts`, `dto.ts`, `errors.ts`, `types.ts`, `fal-gateway.ts`, `mock-gateway.ts`, `provider.ts`).
- Built reliability utilities (`session.ts`, `idempotency.ts`, `validation.ts`).
- Added `scripts/verify-sdk.mjs` and focused Vitest suites (`tests/*.test.ts`).
- Verification results (all offline, zero fal API calls):
  - `npm run verify:sdk`: passed (all 20 boolean checks `true` on `@fal-ai/client@1.11.0-alpha.4`, Node `v26.13.1`).
  - `npm run typecheck`: passed (`tsc --noEmit`, exit 0).
  - `npm run lint`: passed (`eslint .`, exit 0).
  - `npm test`: passed (`vitest run`, 6 files / 24 tests in 1.32s, exit 0).
  - `npm run build`: passed (`next build` Turbopack, Next.js 16.5.3, exit 0).

## Completed — Phase 2 (2026-12-26)
- Added minimal HTTP helpers (`src/lib/http/request.ts`) and lifecycle service (`src/lib/agent/lifecycle.ts`).
- Extended `SessionOwnershipStore` with bounded `artifactIds` ownership enforcement and `IdempotencyLedger` with `releaseRejected()` + `assertServerRuntime()`.
- Implemented 4 API routes: `POST /api/session`, `POST /api/responses`, `GET /api/responses/[id]`, `POST /api/responses/[id]/answer` (`Cache-Control: no-store`).
- Fixed `mock-gateway.ts` `advanceRecord()` to preserve `fal.pending_submission` across polls until exact-key retry succeeds (caught by Phase 2 integration test).
- Kept `src/app/page.tsx`, `layout.tsx`, and `globals.css` completely untouched (zero UI changes).
- Corrected earlier `verify:sdk` note (`19` → `20` boolean checks).
- Verification results (all offline, zero fal API calls):
  - `npm run verify:sdk`: passed (20/20 boolean checks `true`).
  - `npm run typecheck`: passed (`tsc --noEmit`, exit 0).
  - `npm run lint`: passed (`eslint .`, exit 0).
  - `npm test`: passed (`vitest run`, 7 files / 31 tests in 502ms, exit 0).
  - `npm run build`: passed (`next build` Turbopack, Next.js 16.5.3, all 4 dynamic API routes compiled, exit 0).

## Completed — Phase 3 (2026-12-26)
- Extracted and inspected Stitch export (`atelier_vesper_design_system.md` + 5 screen HTML/PNG references) in scratch directory outside the repo; copied only the 3 starter images into `public/starters/`.
- Configured Atelier Vesper `@theme inline` tokens (`#FBF9F6`, `#6C1605`, `#356476`, `#BAEAFE`), self-hosted Fraunces/Inter/IBM Plex Mono via `next/font/google`, and inline SVG icons (zero CDN dependencies, zero new npm packages).
- Built pure client logic (`src/lib/client/{constants,storage,studio-logic,api}.ts`) and modular UI components (`src/components/{icons,studio-header,welcome-view,workspace-view,artwork-stage,progress-card,interaction-cards,lightbox-modal,studio-app}.tsx`) wired solely to the 4 Phase 2 API routes.
- Added `tests/client-studio.test.ts` (8 tests) covering framing composition, atomic snapshot replacement & stale-sequence protection, duplicate submission guards, retryable vs definitive errors, truthful download/open actions, unique take collection, dynamic clarification drafts, and corrupt-storage recovery.
- Fixed 3 React 19 ESLint hook errors cleanly (`react-hooks/refs` and `react-hooks/set-state-in-effect`) and 3 browser-spotted UI polish issues (`Partial result` follow-up composer unlock, compact mobile header ordering, and mobile Welcome textarea placeholder fit).
- Verification results (all offline, zero fal API calls, zero backend edits):
  - `npm run verify:sdk`: passed (20/20 boolean checks `true`).
  - `npm run typecheck`: passed (`tsc --noEmit`, exit 0).
  - `npm run lint`: passed (`eslint .`, exit 0).
  - `npm test`: passed (`vitest run`, 8 files / 39 tests in 669ms, exit 0).
  - `npm run build`: passed (`next build` Turbopack, Next.js 16.5.3, exit 0).
  - Real browser verification passed across all 11 checks on `http://127.0.0.1:3000` (mock mode) at `1280×800` and `390×844` (0 console errors, 0 page errors, 0 broken images, 0 horizontal overflow).

## Completed — Phase 4: Final Compliance Audit (2026-12-26)
- Audited entire repository against the original GoStudio Notion assignment, mandatory deliverables, README rules, security hygiene, error handling, and production readiness.
- Updated `README.md` with explicit `npm run dev` / `npm run build` + `SESSION_SECRET` `npm run start` instructions, complete env var table, mock-vs-live verification matrix, prioritized V1/V2 lists at the top, production limitations, and link to `WRITEUP.md`.
- Added concise one-page write-up in `WRITEUP.md` (`777` words measured in Phase 4).
- Verified `npm audit` (all 494 packages incl. prod/dev/peer/optional): **0 vulnerabilities**.
- Verified security & client-boundary scan: `0` unsafe DOM/eval/CDN/`NEXT_PUBLIC_` hits, `0` runtime server-module imports across all 8 `"use client"` files.
- Verified **fresh clone** from `Satyamaxxing/gostudio-creative-agent` (`6f164f8`) in clean scratch directory:
  - `npm ci`: exit `0` (`388` packages in `26s`).
  - `npm run verify:sdk`: exit `0` (`20/20` boolean checks `true`).
  - `npm run typecheck`: exit `0`.
  - `npm run lint`: exit `0`.
  - `npm test`: exit `0` (`8` files / `39` tests in `795ms`).
  - `npm run build`: exit `0`.
  - `next start` smoke test (`127.0.0.1:3001`, mock mode): `GET /` → HTTP `200`, `POST /api/session` → HTTP `201` (`Cache-Control: no-store`, `liveVerified: false`).
- Final workspace re-run passed (`verify:sdk` 20/20, `typecheck` 0, `lint` 0, `test` 8 files / 39 tests in `592ms`, `build` 0).

## Completed — Phase 4A & 4B: Live Preflight & Single Controlled Smoke Test (2026-12-26)
- **Phase 4A (read-only preflight):** Verified `.env.local` gitignored (`0` tracked secrets, `0` `NEXT_PUBLIC_` matches), confirmed supplied GoStudio test key works with `@fal-ai/client@1.11.0-alpha.4` (`models.listAgentModels`, `preferences.retrieve`, `settings.defaults.retrieve`, `conversations.list`, and `models.capabilities` for all 6 permitted models returned HTTP `200`). Discovered account defaults had `confirmImage: false`, `reviewBeforeGenerating: false`, and `effectivePreferredModels: {}`.
- **Safeguards added:** Pinned `vitest.config.mts` `test.env` to force `FAL_AGENT_MODE="mock"` and blank credentials (empirically verified against hostile shell `FAL_AGENT_MODE=live`). Added allowlist-validated `FAL_AGENT_PREFERRED_IMAGE_MODEL` (`fal-ai/flux/schnell` default) and server-enforced `reviewBeforeGenerating: true` in `src/lib/agent/{config,fal-gateway}.ts` without mutating global account settings.
- **Verification suite:** `verify:sdk` (`20/20`), `typecheck` (`0`), `lint` (`0`), `test` (`8` files / `40` tests in `633ms`), `build` (`0`).
- **Phase 4B (1 controlled live Turn 1 request, ₹0 personal spend):**
  - Submitted verbatim `fal-ai/flux/schnell` mug prompt on `http://127.0.0.1:3006` (live mode).
  - Agent paused at `waiting_for_input` (~`26.0s` wall-clock from click; approval rev ~`11.0s`) with `reviewBeforeGenerating: true` and `approvalMode: "ask"`.
  - Read-only `responses.retrieve` independently confirmed `fal.operation.name === "fal-ai/flux/schnell"` (`submit_single_model_run`, estimated `$0.003`).
  - Clicked `Approve & generate` once; reached `completed` in `~4.2s` (`4,232ms`) with real `image/jpeg` artifact (`dcnsqhkregjaampebe5g`) loaded from `v3b.fal.media` (`Open image` truthful cross-origin link, `0` console errors).
  - Cross-session ownership verified live: fresh session `GET /api/responses/resp_usvclgd70ktet4t5e37b` returned **HTTP `404`**.
  - Cost summary read right after completion: `totalCostNanoUsd: 0`, `pricedRequestCount: 0`, `unpricedRequestCount: 1`, `pricingSettling: true` (estimated `$0.003`; final settlement pending).
  - Stopped after Turn 1 (no refinement, no second generation, no retry with new key).

## Completed — Phase 4C: Product Branding (`unrendered.`) & Live UX Polish (2026-12-26)
- Renamed user-facing product brand from Atelier Vesper to **unrendered.** (`Everything begins with imagination.` / `Imagined by you. Rendered by AI.`) across `layout.tsx`, `studio-header.tsx`, `welcome-view.tsx`, `studio-app.tsx`, `constants.ts` (`unrendered_studio_v1`), `studio-logic.ts` (`unrendered-take-{n}.{ext}`), `README.md`, `WRITEUP.md`, and `DECISIONS.md` (D15). Preserved approved Stitch layout, colors, and typography; kept GitHub repository name `gostudio-creative-agent` (`PRIVATE`).
- Extracted shared 6-model allowlist into `src/lib/agent/models.ts` and added `verifyLiveApprovalModel()` in `src/lib/agent/lifecycle.ts` (blocks live `approve` on missing/empty operation → `409 APPROVAL_MODEL_UNVERIFIED` or non-permitted model → `403 MODEL_NOT_PERMITTED`; never blocks declines; releases idempotency reservation cleanly).
- Fixed all 3 observed Phase 4B live UX issues:
  - Stale pre-approval agent text after completion labeled `"Creative agent · pre-approval note"` with explicit completion caption (original text preserved verbatim).
  - `ApprovalCard` resolves `target.item_id` → `fal.operation.name` + `kind · status` (also mirrored in `mock-gateway.ts` `approve` scenario so mock UI exercises the real shape).
  - `fal-gateway.ts` `liveVerified` updated to `true` (`"Live mode · fal Agent"` with tooltip clarifying single Phase 4B Turn 1 smoke test only).
- Verification results (mock mode only, zero further live fal requests, `₹0` personal spend):
  - `npm run verify:sdk`: passed (`20/20` boolean checks `true`).
  - `npm run typecheck`: passed (`tsc --noEmit`, exit `0`).
  - `npm run lint`: passed (`eslint .`, exit `0`).
  - `npm test`: passed (`vitest run`, `8` files / `42` tests in `707ms`, exit `0`, mock-isolated even with `.env.local` set to `live`).
  - `npm run build`: passed (`next build` Turbopack, exit `0`).
  - `WRITEUP.md` word count: `903` words.
  - Real browser verification (mock mode on `http://127.0.0.1:3007` with blank `FAL_KEY*`): verified `unrendered.` branding, `<title>`, tagline/statement, zero `Atelier Vesper` hits, 3 starter PNGs (`200 OK`), `Take 1` `unrendered-take-1.svg` download + `image/svg+xml · Simulated` meta, resolved `ApprovalCard` (`Simulated image generation` / `image_generation · queued`, no opaque IDs) + `Decline` flow, and mobile `390×844` layout (zero overflow, compact header, no textarea inner scrollbar).

## Completed — Phase 4D: Controlled Live 2-Turn Refinement Verification (2026-12-26)
- Settled billing verified read-only for prior Phase 4B Turn 1 (`resp_usvclgd70ktet4t5e37b`, `fal-ai/flux/schnell`): exact **`$0.003`** (`totalCostNanoUsd: 3000000`, `pricedRequestCount: 1`, `pricingSettling: false`).
- Because restarting the local server resets the in-memory `SessionOwnershipStore`, executed one continuous fresh live session on `http://127.0.0.1:3008` (`conversationId: 3up8fbnplsq01td7gttm`, `₹0` personal spend):
  - **Turn 1 (`resp_ont53a9guu9ofd33bho8`):** `fal-ai/flux/schnell` paused at approval gate in `~10.42s` (`Permitted model` badge, `Proposed model: fal-ai/flux/schnell`, `Action: generation · queued`, est. `$0.003`); independently verified via read-only `responses.retrieve`, approved once, completed in `~3.82s` with real `image/jpeg` on `v3b.fal.media` (`fal-ai/flux/schnell · image/jpeg`, exact settled **`$0.003`**).
  - **Turn 2 (`resp_eu6tookr851nkl7rdon3`):** Follow-up refinement on the **same `conversationId`** paused at approval gate in `~11.82s` (`Permitted model`, `Proposed model: google/nano-banana-2.1/edit`, `Action: generation · queued`, est. `$0.04888091`) with `Take 1` preserved on stage; independently verified via read-only `responses.retrieve`, approved once, completed in `~24.75s` with real `image/png` (`google/nano-banana-2.1/edit · image/png`, exact settled **`$0.045769919`**).
  - **Total Phase 4D settled cost:** `48,769,919` nano-USD = **`$0.048769919`** (`pricedRequestCount: 2`, `unpricedRequestCount: 0`, `pricingSettling: false`, `costLookupFailed: false`). Cumulative GoStudio test-credit spend (4B + 4D): **`$0.051769919`**.
  - Verified `Take 1` ↔ `Take 2` switching (distinct metadata & URLs, untouched original preserved), full-size lightbox preview + `Escape` close, zero leftover approval cards, and cross-session GET `404` on `resp_eu6tookr851nkl7rdon3`.
- **Real SDK quirk caught & fixed (`extractAssistantMessages` / D16):** `@fal-ai/client@1.11.0-alpha.4` concatenated Turn 2's two separate `message` items in `output_text` with zero separator (`"light.Your edited"`), which also triggered a redundant completion caption on Turn 2. Updated `studio-logic.ts` and `workspace-view.tsx` to render each `dto.output` message separately and added regression assertions in `tests/client-studio.test.ts`.

## Completed — Phase 5A: Reviewer Security & Render Deployment Prep (2026-12-26)
- Implemented zero-dependency reviewer authentication (`src/lib/security/auth.ts`), always enforced when `NODE_ENV=production` (rejects `REVIEWER_AUTH_ENABLED=false` in prod; fails closed on missing `REVIEWER_USERNAME`, missing/short `REVIEWER_PASSWORD` `<12` chars, or missing/short `SESSION_SECRET` `<32` chars). Uses constant-time SHA-256 + `timingSafeEqual`, domain-separated HMAC cookies (`unrendered_auth`, `HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS, 8-hour expiry, invalidated immediately on username/password/secret rotation).
- Added `/login` (`src/app/login/page.tsx`, `src/components/login-form.tsx`) in the approved `unrendered.` editorial style, Server Component auth check in `src/app/page.tsx`, `Sign out` pill in `StudioHeader` clearing cookies + `localStorage`, and `AUTH_REQUIRED` redirect handling in `StudioApp`.
- Protected all 4 studio API routes (`POST /api/session`, `POST /api/responses`, `GET /api/responses/[id]`, `POST /api/responses/[id]/answer`) directly with `requireReviewerAuth(request)` so direct API calls never bypass auth (even with a valid `gostudio_agent_sid` cookie).
- Added `POST /api/auth/login`, `POST /api/auth/logout`, and minimal unauthenticated `GET /api/health` (`{ status: "ok" }`, `Cache-Control: no-store`, zero info disclosure).
- Added bounded in-memory sliding-window limiters (`src/lib/security/rate-limit.ts`) for login attempts (`15/15m` req, `5/15m` failed per IP, `25/15m` global failures) and **new** non-replayed `POST /api/responses` creates (`12/hr` per session, `25/hr` global, `Retry-After` on `429`), clearly documented as resetting on restart / Render spin-down and **not** a guaranteed spend cap.
- Added security headers (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`) in `next.config.ts`, updated `.env.example`, and created `render.yaml` for a single Render Free Node.js web service (`plan: free`, `buildCommand: npm ci --include=dev && npm run build`, `startCommand: npx next start -H 0.0.0.0 -p ${PORT:-10000}`, `healthCheckPath: /api/health`, `autoDeploy: false`).
- Verification results (**mock mode only**, zero additional live fal requests, `₹0` personal spend):
  - `npm run verify:sdk`: passed (`20/20` boolean checks `true`).
  - `npm run typecheck`: passed (`tsc --noEmit`, exit `0`).
  - `npm run lint`: passed (`eslint .`, `0` errors, `0` warnings).
  - `npm test`: passed (`9` files / `48` tests in `604ms`, exit `0`, including 6 new tests in `tests/reviewer-auth.test.ts`).
  - `npm run build`: passed (`next build` Turbopack, exit `0`).
  - Local `next start -H 0.0.0.0 -p 3009` (mock mode): `GET /api/health` → `200 {"status":"ok"}`, `GET /` → `307 /login`, security headers verified (`X-Powered-By` stripped), all 4 unauthenticated studio API routes → `401`.
  - Real browser verification (`http://127.0.0.1:3009`): unauthenticated redirect → `/login`, wrong password inline `"Invalid username or password."`, valid sign-in → `"Demo mode · Simulated output · No credits used"` + `Sign out` + mock `Take 1` completed, `Sign out` cleared session and re-blocked `/`.
  - Fail-closed missing-password test (`127.0.0.1:3010`): `/` rendered `"Studio configuration incomplete"` (`HAS_APP=False`), `POST /api/session` returned HTTP `500`.

## Completed — Phase 5B (Cancelled) → Upstash Redis + Vercel Hobby Migration (2026-12-26)
- Cancelled Render Free deployment (prior `render.yaml` removed) after owner switched hosting architecture to **Vercel Hobby** (`$0`, personal/non-commercial, `300s` Fluid Compute max duration) + **Upstash Redis Free** (`$0`, no card, `500,000` commands/month, `250 MB`, `10 GB/month`, REST API + Lua `EVAL`).
- Added `vercel.json` (`maxDuration: 60` for `src/app/api/**/*.ts`) and updated `.env.example`, `README.md`, and `DECISIONS.md` (`D18`).
- Added zero-dependency Upstash Redis REST client (`src/lib/storage/upstash-kv.ts`) and shared state abstraction (`src/lib/storage/state-store.ts`) retaining in-memory adapters for offline dev/tests:
  - Persistent `unrendered:store_instance_id` (`SET NX`) so normal serverless cold starts recover seamlessly while Redis flushes trigger `409 RECOVERY_UNAVAILABLE`.
  - Redis `SET` pipelines for session/conversation/response/artifact ownership.
  - Atomic Lua `EVAL` scripts for idempotency reservations (`NEW`/`EXISTING`/`CONFLICT`), `markAccepted`, `markUncertain`, conditional `releaseRejected`, stale `in_flight` CAS claims, and fixed-window rate limits (`INCR` + `EXPIRE`).
  - Optional shared `MockKvAdapter` in `mock-gateway.ts` / `provider.ts` so hosted mock mode persists across serverless instances.
  - Distributed `in_flight` wait/poll + stale CAS recovery in `lifecycle.ts` so concurrent duplicates across separate instances do not start duplicate runs.
  - Fail-closed production guard: `VERCEL=1` / `VERCEL_ENV` always requires Upstash Redis (`ALLOW_IN_MEMORY_STATE=true` rejected with `500 INVALID_CONFIG`); `NODE_ENV=production` requires Upstash unless `ALLOW_IN_MEMORY_STATE=true` is explicitly set for offline local `next start`; Redis failures throw `503 STORAGE_UNAVAILABLE` with token redaction and never silently fall back to memory.
- Added `STORAGE_UNAVAILABLE` error code (`errors.ts`, `studio-app.tsx`, retryable in `studio-logic.ts` while keeping `503 MISSING_CREDENTIALS` non-retryable).
- Updated all 5 API routes (`auth/login`, `session`, `responses`, `responses/[id]`, `responses/[id]/answer`) to use `resolveSharedStateStore()` and async rate-limit helpers.
- Verification results (**offline/mock only**, zero live fal calls, `₹0` personal spend):
  - `npm run verify:sdk`: passed (`20/20` boolean checks `true`).
  - `npm run typecheck`: passed (`tsc --noEmit`, exit `0`).
  - `npm run lint`: passed (`eslint .`, `0` errors, `0` warnings).
  - `npm test`: passed (`10` files / `52` tests in `767ms`, exit `0`, including 4 distributed two-instance Redis tests in `tests/distributed-storage.test.ts`).
  - `npm run build`: passed (`next build` Turbopack, exit `0`).

## Completed — Real Upstash Redis Free Integration Verification (2026-12-26)
- **Bug caught & fixed before deploying:** Added `FAL_AGENT_MODE` namespace isolation (`unrendered:mock:*` vs `unrendered:live:*`) in `src/lib/storage/state-store.ts` (with `mockKv = null` in live mode, distinct per-mode `storeInstanceId`, mode-isolated generation quotas, and shared `unrendered:auth:rl:*` login protection) so switching `mock` → `live` on the same Redis database can never reuse mock conversations, artifacts, or idempotency keys. Added regression test in `tests/distributed-storage.test.ts` (`10` files / `53` tests passing).
- **Direct real Upstash REST & Lua verification** (isolated expiring `unrendered_verify_<runId>:*` prefix, `EX 120`, exact `DEL` cleanup, zero `FLUSHALL`, zero live fal calls):
  - `PING` latency across 5 calls: `[2196.9, 35.3, 50.9, 79.9, 42.1]` ms (**median `50.9 ms`**; initial `2.2s` TLS/cold wake).
  - `10/10` checks passed: 5-way concurrent Lua `EVAL` race (`1 NEW` / `4 EXISTING`), `CONFLICT` detection, mode isolation, `accepted` + safe `releaseRejected`, stale `in_flight` CAS claim, `uncertain`, atomic rate limiting with TTL, and bad-token `401` fail-closed. Cleaned up `8/10` keys (other 2 were never created or already deleted by `releaseRejected`).
- **Two-instance real `next start` verification against real Upstash** (`:3011` and `:3012`, plus fresh restart `:3013` and unreachable-Redis `:3014`, all `FAL_AGENT_MODE=mock` with blank `FAL_KEY*`):
  - `9/9` checks passed: `loginA`, `up_mock_*` Redis selected, identical `storeInstanceId` across `:3011` & `:3012`, simultaneous duplicate `POST /api/responses` returned same ID (`201` + `200 replayed: true`), mock polled & completed on `:3012`, cross-session GET `404`, shared `429` + `Retry-After` across servers, killed `:3011` → fresh `:3013` recovered completed response with same `storeInstanceId`, and unreachable Redis failed closed with **`503 STORAGE_UNAVAILABLE`**. Cleaned up `13/16` keys (3 never written).
- **Regression suite (post-fix):** `verify:sdk` (`20/20`), `typecheck` (`0`), `lint` (`0` errors, `0` warnings), `test` (`10` files / `53` tests in `1.12s`), `build` (`0`).
- *(Config note observed safely without printing values: `.env.local` still has `FAL_AGENT_MODE=live` and lacks local `SESSION_SECRET`/`REVIEWER_*` — all verification runs explicitly overrode `FAL_AGENT_MODE=mock` and blanked `FAL_KEY*`.)*

## Completed — Hosted Vercel Hobby + Upstash Mock-Mode Deployment (2026-12-26)
- Created Vercel **Hobby** project **`unrendered`** (`prj_gOvkUx0PpvF1Ql54SP9ACdpjYCVy`, `satyam-kumars-projects-7566d653`), connected private repo `Satyamaxxing/gostudio-creative-agent` (`main`), set Framework Preset → `Next.js` (fixed initial `Other` preset `404`), moved `maxDuration` into App Router route exports (`07b9f27`; fixed `vercel.json` `functions` pattern error), pinned `regions: ["bom1"]`, and ignored `.vercel/`.
- Configured **8 Production env vars** (`FAL_AGENT_MODE=mock`, `FAL_AGENT_PREFERRED_IMAGE_MODEL=fal-ai/flux/schnell`, `FAL_AGENT_TIMEOUT_MS=30000`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `SESSION_SECRET`, `REVIEWER_USERNAME=<redacted — stored in Vercel & .env.local>`, random 32-char `REVIEWER_PASSWORD` stored as Vercel Secret and saved locally in gitignored `.env.local` — **never printed/committed**). `FAL_KEY` and `ALLOW_IN_MEMORY_STATE` are **not** set on Vercel.
- **Production URL:** `https://unrendered-lac.vercel.app` (`dpl` deployment `4ffZuUyxUj7v1zLf7Ewgv1HwUQJK`, `Ready`, `bom1::bom1`). *(Note: `unrendered.vercel.app` belongs to another site.)*
- **Verified unauthenticated public / incognito access:** `GET /api/health` → `200 {"status":"ok"}` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `HSTS`), `GET /` → `307 https://unrendered-lac.vercel.app/login`, `GET /login` → `200` (`HAS_REVIEWER_SIGN_IN=True`, `HAS_VERCEL_SSO=False` — no Vercel account required!), all 4 unauth studio API routes → `401`.
- **Verified authenticated HTTPS + real Upstash flow (`11/11` passed, zero live fal calls, `₹0` spend):**
  - Wrong password rejected (`401`); valid login `200` (`106.4 ms`) with `HttpOnly`, `SameSite=Lax`, `Secure`, `Max-Age=28800`.
  - `POST /api/session` `201` (`118.8 ms`): `mode: "mock"`, `credentialsConfigured: false`, `storeInstanceId` prefix **`up_mock_`** (real Upstash connected), `sid` cookie `HttpOnly`/`SameSite=Lax`/`Secure`.
  - Mock Turn 1 generation + Turn 2 refinement (same `conversationId` + owned `artifactRef`) both completed; session recovery `recovered: true` with same `storeInstanceId`; cross-session GET `404`; logout cleared both cookies (`Max-Age=0`) and blocked API (`401`). Cleaned up **`14/14`** test keys in Upstash.
- **Browser rendering verified** at `1280×900` and `390×844` on `/login` (`0` console errors, `0` failed requests across 12 assets including 4 `.woff2` fonts, zero horizontal overflow).

## Completed — Vercel Production Switched to Live Mode (2026-12-26)
- Configured `FAL_KEY` (from `.env.local`, stored as Vercel Secret — never printed/committed) and switched `FAL_AGENT_MODE=live` in Vercel Production (`9` total env vars; `ALLOW_IN_MEMORY_STATE` unset).
- Redeployed **`https://unrendered-lac.vercel.app`** (`unrendered-nci8f69s1`, `Ready in 35s`, `bom1::bom1`).
- **Zero-credit hosted verification (`11/11` passed, zero `POST /api/responses` calls, zero fal credits consumed):**
  - `GET /api/health` → `200 {"status":"ok"}`; `GET /` → `307 /login`; all 4 unauth studio API routes → `401`.
  - Wrong password → `401`; valid login → `200` (`236.3 ms`) with `HttpOnly`, `SameSite=Lax`, `Secure`, `Max-Age=28800`.
  - `POST /api/session` → `201` (`106.7 ms`): `mode: "live"`, `sdkVersion: "1.11.0-alpha.4"`, `credentialsConfigured: true`, `liveVerified: true`, `storeInstanceId` prefix **`up_live_*`** (isolated from `up_mock_*`), `sid` cookie `HttpOnly`/`SameSite=Lax`/`Secure`.
  - `live` rejected mock ID `GET /api/responses/mock_resp_1` with `404`; logout cleared both cookies (`Max-Age=0`) and re-blocked API (`401`). Cleaned up **`2/2`** test Redis keys (`DEL` only).

## Unverified / Remaining
- **No hosted live generation call has been executed** on `https://unrendered-lac.vercel.app` (intentionally skipped to avoid extra credit spend; local live Turn 1 + Turn 2 generation was verified in Phases 4B + 4D).
- Confirm Upstash DB region in Upstash Console matches Vercel `bom1` Mumbai (current live RTT: `106.7 ms` session init).
- Vercel runs **Node.js `26.x`** automatically due to `engines.node: ">=22.22.0"` (matches local `v26.13.1`).
- Live clarification forms, live error payloads, provider-side blocking of non-permitted models, and post-fix live D16 two-message re-render remain **unverified**.
- Local untracked `AGENTS.md` and `h origin main` remain unstaged; external empty commit `6f164f8` untouched; repository remains `PRIVATE`.

## Completed — Final Documentation & Public-Repo Security Audit (2026-12-28)
- Repository `https://github.com/Satyamaxxing/Unrendered-Creative-agent` is now `PUBLIC` (previously `PRIVATE`).
- Synchronized `README.md` (added live URL, `4:34` YouTube demo link `https://youtu.be/FNef9T7JxMk`, Mermaid architecture diagram, current UI/module structure, Pexels illustrative provenance, `11/56` mock test results, Jan 2, 2027 key expiry risk) and `WRITEUP.md` (one-page scope, explicit image-over-video rationale, accurate verification caveats).
- Redacted `REVIEWER_USERNAME` from line 151 of `PROGRESS.md` (flagged prior history commits `7085eca`/`e712d16`, `tests/reviewer-auth.test.ts:28`, and demo frame `0:37` for owner review/rotation — zero passwords, API keys, Redis tokens, or session secrets exposed).
- Verified YouTube demo visibly shows `fal-ai/flux/schnell` Take 1 generation and `google/nano-banana-2.1/edit` Take 2 refinement; noted browser address bar is cropped out so hosted live-generation origin is not claimed as independently confirmed from video frames alone.
- Offline regression suite on `main` (`228480d`, `FAL_AGENT_MODE=mock`, blank `FAL_KEY*`/`UPSTASH_*`): `verify:sdk` (`20/20`), `typecheck` (`0`), `lint` (`0` errors; `4` warnings from untracked local `.github/modernize/` hook file only), `test` (`11` files / `56/56` in `853ms`). Zero fal calls, `₹0` spent.

## Next Step — Final Submission
- Review whether to rotate `REVIEWER_USERNAME` (due to public repo history & demo frame), optionally merge `chore/submission-audit-fixes` (`22e057c`, which adds explicit `ApprovalCard` cost-estimate row + visible `#collection`/`#motion`/`#takes` subtitles), clean stray untracked local files, and email `careers@email.gostudio.ai` before Dec 31 (noting reviewer credentials privately and the Jan 2, 2027 test-key expiry).
