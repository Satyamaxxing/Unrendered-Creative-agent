# unrendered. — Conversational AI Creative Studio

*Everything begins with imagination.* · **Imagined by you. Rendered by AI.**

Built for the **GoStudio.ai Product Engineering Intern Assignment** using the official fal Agent SDK (`@fal-ai/client@1.11.0-alpha.4`), Next.js 16 App Router, TypeScript, Tailwind CSS v4, Upstash Redis Free, and Vercel Hobby.

| Link | Details |
| --- | --- |
| **Live Product** | **[https://unrendered-lac.vercel.app](https://unrendered-lac.vercel.app)** *(reviewer login required; credentials shared separately)* |
| **Final Demo Video** | **[https://youtu.be/FNef9T7JxMk](https://youtu.be/FNef9T7JxMk)** *(`4:34` · reviewer sign-in, FLUX Schnell generation & Nano Banana 2.1 Edit refinement)* |
| **Source Repository** | [https://github.com/Satyamaxxing/Unrendered-Creative-agent](https://github.com/Satyamaxxing/Unrendered-Creative-agent) *(public)* |
| **Documentation** | [`WRITEUP.md`](WRITEUP.md) (one-page write-up) · [`DECISIONS.md`](DECISIONS.md) (architecture log) · [`PROGRESS.md`](PROGRESS.md) (phase log) · [`MOTION-ASSETS.md`](MOTION-ASSETS.md) (Pexels video provenance) |

> **Honest Status & Key Expiry:** All automated tests run offline in **mock mode** (`11` files / `56` passing tests, `20/20` SDK export checks, `₹0` personal spend). Real two-turn live generation was verified locally (`fal-ai/flux/schnell` → `google/nano-banana-2.1/edit`, `$0.051769919` settled GoStudio test credits). Hosted Vercel (`unrendered-lac.vercel.app`) is configured in `live` mode and passed zero-credit smoke checks (`up_live_*` Redis connected, `401` unauth, `Secure` cookies). The YouTube demo shows sign-in, `fal-ai/flux/schnell` generation, and `google/nano-banana-2.1/edit` refinement, **but its browser address bar is cropped out**, so hosted live-generation origin is not claimed as independently verified from video frames alone. **GoStudio's provided test `FAL_KEY` expires on January 2, 2027** — live generations after expiry fail closed with an auth error and never silently fall back to mock output.

## Version 1 Features (Implemented)

- **Unified warm-parchment editorial experience (`unrendered.`):** Self-hosted `Fraunces`, `Inter`, and `IBM Plex Mono` across three cohesive surfaces:
  - **Minimal `/login` gate:** Centered brand mark, `Sign in` form with `Enter username` / `Enter password` placeholders, show/hide password toggle, and zero WebGL loaded prior to authentication.
  - **Immersive `/` welcome hero & editorial sections:** Interactive light-theme WebGL `ParticleAgent` (with full-screen swirl arrival, static SVG fallback, and `prefers-reduced-motion` support), prefill-only starter/collection cards (never auto-submit), framing preference chips (prompt hints, not guaranteed output dimensions), draft-overwrite confirmation dialog, `Studio Mode` / `Agent Status` / `+ New session` / account popover header, model showcase (`#models`), interactive Phase 4D Take 1 / Take 2 comparison (`#takes`), FAQ disclosures (`#faq`), and editorial footer.
  - **Conversational studio workspace:** Split conversation + gallery matte artwork stage aligned to the same warm-parchment tokens (`[data-studio-workspace]`), preserving previous takes, full-size lightbox preview (`Escape` closes), and truthful `Download` / `Open image` fallbacks (defensive `<video controls>` rendering included). The active workspace omits the redundant live-mode badge while always showing `"Demo mode · Simulated output · No credits used"` in mock mode.
- **Server-only fal Agent SDK integration (`@fal-ai/client@1.11.0-alpha.4`):** Fail-closed `mock` / `live` provider boundary (`mock` default locally; `live` on Vercel with server-only `FAL_KEY`), explicit non-enumerable getter normalization (`dto.ts`), and per-message rendering (`extractAssistantMessages()`).
- **Multi-turn conversational refinement:** Follow-up turns carry `conversationId` and owned `artifactRef` IDs so earlier takes stay preserved and selectable.
- **Human-in-the-loop clarifications & live approval gate:** Dynamic forms driven strictly by `response.pendingInputs`. Live mode enforces `reviewBeforeGenerating: true` server-side; `ApprovalCard` resolves `target.item_id` → `fal.operation.name`, displays fal's approval prompt text (including estimated cost when fal includes it), and blocks live approvals for missing or non-permitted models while always allowing declines.
- **Reliability, recovery & duplicate-spend prevention:** Create-and-poll lifecycle (`~1.2s`, indeterminate progress bar, no invented `%` / ETA / dimensions or unsupported `Stop` button), namespaced idempotency keys (`gs:{op}:{sha256(session)[:16]}:{sha256(key)[:32]}`), atomic Upstash Lua reservations with distributed `in_flight` wait/CAS recovery, `pendingSubmission` saved-answer retry, partial-failure artifact retention, and `409 RECOVERY_UNAVAILABLE` reset detection (`x-store-instance-id`).
- **Reviewer auth & shared credit-protection limits:** Production-enforced login gate, constant-time credential verification, domain-separated `HttpOnly`/`SameSite=Lax`/`Secure` HMAC cookies (`8h` expiry), logout clearing both cookies, direct `401` enforcement across all four studio API routes, security headers in `next.config.ts`, and atomic Upstash Redis rate limits for login attempts and **new** generation creates.

## Version 2 Roadmap (Deferred, Priority Order)

1. **Image, video & URL reference uploads** — Lets SMBs edit real product photos and match brand references instead of starting from text alone.
2. **Dedicated video generation workflows (with cost-confirm gate)** — Lets creators animate approved stills into ads and reels while guarding against higher per-run video costs.
3. **Cross-device conversation history & user accounts** — Lets returning users revisit past threads and generated assets from any device.
4. **Reusable creative skills / studio presets** — Lets repeat users apply saved brand lighting, mood, and framing recipes in one click.
5. **Model & aspect-ratio preference controls** — Lets power users tune speed, quality, and framing without cluttering the default flow.
6. **Plan preview/editing, cancellation route & SSE snapshot streaming** — Lets users inspect or cancel multi-step plans before spending credits and receive push updates immediately.
7. **Dynamic OpenUI forms** — Supports richer agent-generated forms beyond standard clarifications and approvals.
8. **Audio & 3D generation** — Expands the studio to voiceovers, music beds, and product turntables once visual workflows are proven.
9. **Multi-tenant production infrastructure** — Adds a database, durable object storage, hard billing quotas, and CSP hardening for public multi-user launch.

## Illustrative vs. Live-Generated Assets

To avoid misrepresenting media provenance:

- **Verified live `unrendered.` outputs (static showcase, zero API calls):** [`public/showcase/ceramic-mug-take-1.webp`](public/showcase/ceramic-mug-take-1.webp) (`fal-ai/flux/schnell`, settled `$0.003`) and [`public/showcase/ceramic-mug-take-2.webp`](public/showcase/ceramic-mug-take-2.webp) (`google/nano-banana-2.1/edit`, settled `$0.045769919`) from Phase 4D local live testing (no private IDs or signed URLs committed).
- **Illustrative prompt & design references (NOT generated by `unrendered.`):** [`public/starters/`](public/starters/) (`brass-lamp.webp`, `botanical-serum.webp`, `pourover-set.webp`), `public/showcase/interior-desk-study.webp`, `public/showcase/editorial-dusk-lamp.webp`, and `public/images/unrendered-hero-artwork.webp`.
- **Independent stock video references (NOT generated by `unrendered.`):** The four looping clips in [`public/motion/`](public/motion/) (`shore`, `portrait`, `serum`, `coffee`) are 7-second silent excerpts from Pexels used strictly as editorial motion references; see [`MOTION-ASSETS.md`](MOTION-ASSETS.md) for creator credits and license terms. `unrendered.` V1 generates and edits **images only**.

## Architecture

```mermaid
flowchart LR
  Browser["Browser (React 19 + Next.js UI)"]
  Routes["Next.js 16 App Router API<br/>(Vercel Hobby · bom1)"]
  Guards["Auth, CSRF, Validation,<br/>Session Ownership, Idempotency<br/>& Rate Limits"]
  Redis["Upstash Redis Free<br/>(REST + Atomic Lua · mock/live namespaces)"]
  Gateway["Server-Only Provider Boundary<br/>(@fal-ai/client@1.11.0-alpha.4)"]
  Fal["fal Agent API<br/>(FAL_AGENT_MODE=live)"]
  Mock["Deterministic Mock Gateway<br/>(FAL_AGENT_MODE=mock)"]

  Browser -->|"HTTPS + HttpOnly cookies"| Routes
  Routes --> Guards
  Guards -->|"Ownership sets, Lua locks,<br/>rate windows, storeInstanceId"| Redis
  Guards --> Gateway
  Gateway -->|"live (server FAL_KEY)"| Fal
  Gateway -->|"mock (default locally)"| Mock
```

### Key Engineering Trade-Offs

- **Create-and-poll (`~1.2s`) over SSE:** fal Agent emits complete atomic snapshots rather than token deltas; polling simplifies refresh recovery and avoids long-lived stream timeouts at the cost of `~1s` latency.
- **Explicit DTO normalization (`toResponseDto`):** `@fal-ai/client@1.11.0-alpha.4` exposes `output_text`, `artifacts`, `final_artifacts`, and `pending_inputs` as non-enumerable getters dropped by `JSON.stringify()`. `dto.ts` reads each explicitly; `extractAssistantMessages()` renders individual `dto.output` message items so separate messages are never concatenated (fixing the Phase 4D live SDK quirk).
- **Exact SDK pin (`1.11.0-alpha.4`):** Only `1.11.0-alpha.4` exports the `agent` namespace (`1.11.0` latest and `1.11.0-alpha.6` do not). Verified via `npm run verify:sdk`.
- **Zero-dependency Upstash Redis REST adapter (`SharedStateStore`):** Keeps in-memory adapters for offline dev/Vitest while running atomic Lua `EVAL` scripts and `SET` ownership pipelines on Vercel. Mode namespaces (`unrendered:mock:*` vs `unrendered:live:*`) isolate mock and live state; hosted environments fail closed (`503 STORAGE_UNAVAILABLE`) with zero silent fallback to memory.
- **Steering vs. hard allowlist & cost limits:** `preferredModels` steers model choice rather than enforcing a hard provider-side multi-model allowlist, so `verifyLiveApprovalModel()` independently checks `fal.operation.name` against GoStudio's 6 permitted models (`fal-ai/flux/schnell`, `fal-ai/flux/dev`, `google/nano-banana-2.1`, `openai/gpt-image-2`, `google/nano-banana-2.1/edit`, `openai/gpt-image-2/edit`) before live `approve`. Neither `reviewBeforeGenerating`, `safetyCapUsd`, nor rate limits are guaranteed hard financial spend caps.
- **Note on `ApprovalCard` cost display on `main`:** `main` surfaces fal's approval prompt text (which carried `$0.003` and `$0.048956762` in observed live runs) alongside the resolved model name and action; rendering `dto.usageCost` as a separate metadata row is pending review on branch `chore/submission-audit-fixes`.

## Verification Status

| Scope | Status | Evidence |
| --- | --- | --- |
| SDK exports (`@fal-ai/client@1.11.0-alpha.4`) | Offline-verified | `npm run verify:sdk` (`20/20` `true`, Node `v26.13.1`) |
| Unit, API, auth, rate-limit, header & distributed Redis tests | Mock-verified | `npm test` (`11` files, `56/56` passed in `853ms`, `FAL_AGENT_MODE=mock`, `0` fal calls) |
| TypeScript & ESLint on `main` | Offline-verified | `npm run typecheck` (`0` errors); `npm run lint` (`0` errors; `4` warnings came solely from an untracked local `.github/modernize/` hook file, none from repo code) |
| Production build | Verified on Vercel | Deployment `dpl_72pvVgHzJYd41AXb3zX4xw2pwARe` (`Ready`, `17s`, `bom1`) |
| Real Upstash Redis Free | Live-verified (mock mode) | `10/10` Lua/REST checks (`50.9 ms` median `PING`) + `9/9` two-instance `next start` checks (`PROGRESS.md`) |
| Real fal Agent API (2-turn workflow) | Live-verified (local) | Phases 4B + 4D: `fal-ai/flux/schnell` (`$0.003` settled) → `google/nano-banana-2.1/edit` (`$0.045769919` settled), total `$0.051769919` GoStudio test credits, `₹0` personal spend (`PROGRESS.md`) |
| Hosted Vercel (`unrendered-lac.vercel.app`) | Smoke-verified (zero credits) | `/api/health` `200`, `/` → `307 /login`, `/login` `200` (with placeholders & security headers), all 4 unauth API routes `401`, `up_live_*` Redis connected, `credentialsConfigured: true`, `Secure` cookies (`PROGRESS.md`) |
| Final YouTube demo ([youtu.be/FNef9T7JxMk](https://youtu.be/FNef9T7JxMk)) | Recorded (`4:34`) | Visibly shows sign-in, `fal-ai/flux/schnell` Take 1 (`$0.003` prompt estimate), and `google/nano-banana-2.1/edit` Take 2 (`$0.048956762` prompt estimate). Browser address bar is cropped out, so hosted origin is not independently confirmed from frames alone |
| Live clarify forms, live error payloads, provider-side model blocking & post-fix D16 live view | Unverified | Deferred to preserve GoStudio test credits |

## Setup & Running Locally

Requirements: **Node.js `>=22.22.0`** (tested on `v26.13.1`, npm `11.20.0`).

```bash
npm install
cp .env.example .env.local   # PowerShell: Copy-Item .env.example .env.local
npm run dev                  # Mock mode by default (no API keys or Redis needed)
```

Open `http://localhost:3000`. Mock mode displays `"Demo mode · Simulated output · No credits used"` with a mock-only scenario selector (hidden in live mode).

To run a local production build (`NODE_ENV=production`) offline without Upstash Redis:

```bash
npm run build
SESSION_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))")" \
REVIEWER_USERNAME="reviewer" \
REVIEWER_PASSWORD="replace-with-12-plus-char-password" \
ALLOW_IN_MEMORY_STATE=true \
npm run start
```

### Offline Verification Commands

```bash
npm run verify:sdk   # Offline SDK export check (zero network calls)
npm run typecheck    # tsc --noEmit
npm run lint         # eslint .
npm test             # Vitest (vitest.config.mts forces mock mode & blank FAL_KEY*)
```

## Environment Variables

Template: [`.env.example`](.env.example). Never commit `.env.local` or real credentials.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `FAL_AGENT_MODE` | No | `mock` | `"mock"` or `"live"`. Unknown values fail closed (`500 INVALID_CONFIG`). |
| `FAL_KEY` | Live only | — | Server-only fal API key (alt: `FAL_KEY_ID` + `FAL_KEY_SECRET`). |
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

| Route | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Minimal liveness probe (`{ "status": "ok" }`, `Cache-Control: no-store`, zero config disclosure). |
| `POST /api/auth/login` | Public | Same-origin check, shared login rate limits (`429` + `Retry-After`), constant-time verify, sets `unrendered_auth` (`HttpOnly`, `SameSite=Lax`, `Secure`, `8h`). |
| `POST /api/auth/logout` | Public | Same-origin check; clears `unrendered_auth` and `gostudio_agent_sid`. |
| `POST /api/session` | Auth (prod) | Initializes/recovers `gostudio_agent_sid`; returns mode, SDK version, `credentialsConfigured`, `liveVerified`, and Redis-backed `storeInstanceId`. |
| `POST /api/responses` | Auth (prod) | Validates input (`<=32 KiB`), checks ownership, reserves atomic Lua idempotency key, coordinates concurrent duplicates, and applies rate limits to new creates only. |
| `GET /api/responses/[id]` | Auth (prod) | Polls owned response snapshot (`Cache-Control: no-store`) and registers artifact ownership. |
| `POST /api/responses/[id]/answer` | Auth (prod) | Validates strictly against `pendingInputs` (or `pendingSubmission` replay), enforces `verifyLiveApprovalModel()` before live `approve`, never auto-approves. |

## Project Structure

```text
src/
  app/
    page.tsx                  # Auth-gated Server Component mounting StudioApp
    login/page.tsx            # Reviewer sign-in page (redirects when authenticated)
    globals.css               # Tailwind v4 @theme tokens & editorial animations
    icon.svg / apple-icon.png # Pure-arc SVG favicon & cropped touch icon
    api/                      # 7 Route Handlers (health, auth, session, responses)
  components/
    studio-app.tsx            # Client state coordinator (session, polling, retries)
    studio-header.tsx         # Hero controls (Studio Mode, Agent Status, account menu) & workspace bar
    welcome-view.tsx          # ParticleAgent hero, pill composer & draft-overwrite dialog
    workspace-view.tsx        # Split conversation & gallery matte stage
    artwork-stage.tsx         # Take switcher, lightbox trigger & truthful download/open actions
    interaction-cards.tsx     # Clarification, Approval & PendingSubmission recovery cards
    progress-card.tsx         # Honest indeterminate progress & reported activities
    landing-sections.tsx      # Collection, workflow, take comparison, use cases, models, FAQ
    motion-studies.tsx        # Four Pexels stock video references (illustrative only)
    model-showcase.tsx        # Interactive 4-family / 6-endpoint model viewer
    take-comparison.tsx       # Static Phase 4D Take 1 / Take 2 comparison
    editorial-footer.tsx      # Dark indigo closing invitation & footer
    login-form.tsx            # Minimal centered reviewer sign-in form
    ui/                       # particle-agent.tsx, reveal-on-scroll.tsx, scroll-progress-rail.tsx
  lib/
    agent/                    # config, dto, errors, fal-gateway, mock-gateway, lifecycle, models, provider, types
    client/                   # api, constants, landing-content, storage, studio-logic
    http/request.ts           # Origin guard, bounded JSON body reader, signed session cookies
    security/                 # auth, idempotency, rate-limit, session, validation
    storage/                  # state-store (Upstash Lua + memory), upstash-kv
scripts/verify-sdk.mjs        # Offline SDK export verification
tests/                        # 11 Vitest suites (56 mock-isolated tests)
public/                       # starters/, showcase/, motion/ (Pexels), images/
```
