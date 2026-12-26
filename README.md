# GoStudio.ai — Conversational Creative Image Studio

> **Status:** Phase 2 complete (server API routes, lifecycle orchestration, ownership/idempotency/concurrency protection, HTTP-level mock tests). Visual UI is still deferred until design references are approved. **All live fal Agent API capabilities remain unverified until real credentials and approved credits are available.**

## Version 1 Scope (Planned)
- Real server-side `@fal-ai/client@1.11.0-alpha.4` Agent SDK integration behind a mock/live adapter (mock enabled by default).
- Prompt-to-image generation with inline image artifact rendering (and defensive `<video>` fallback) plus open/download actions.
- Multi-turn refinement via `conversation` and `fal.input_artifact`.
- Genuine progress states (`queued`, `running`, `waiting_for_input`, `cancelling`, `finished`) using create-and-poll.
- Native clarification and approval flows (`pending_inputs` → `responses.answer()`).
- Graceful errors, partial result retention, reload recovery, and namespaced idempotency against duplicate billable requests.
- Product-photography and brand-oriented starter prompts.

## Version 2 Scope (Deferred, Priority Order)
1. **Image, video & URL reference uploads** — Lets SMBs edit their actual product photos and match brand references instead of starting from text alone.
2. **Dedicated video generation workflows (with cost-confirm gate)** — Lets creators animate approved stills into ads/reels while warning about higher per-run video costs.
3. **Cross-device conversation history & user authentication** — Lets returning users access past chats and assets safely across devices.
4. **Reusable creative skills / studio presets** — Lets repeat users apply saved brand style recipes in one click.
5. **Model & aspect-ratio controls** — Lets power users tune speed, quality, and framing without cluttering the default flow.
6. **Plan preview/editing & SSE snapshot streaming** — Lets users review multi-step plans before spending and receive push updates over streams.
7. **Dynamic OpenUI forms** — Supports richer generated forms beyond standard clarifications and approvals.
8. **Audio & 3D generation** — Expands the studio to voiceovers, music beds, and product turntables once visual workflows are proven.
9. **Production infrastructure (DB, rate limits, spend quotas, durable storage)** — Enables safe public multi-user deployment with hard cost caps and persistent URLs.

## Setup & Local Commands

Requirements: Node.js `>=22.22.0` (developed on Node `v26.13.1`).

```bash
npm install
cp .env.example .env.local
```

### Environment Variables
See [`.env.example`](.env.example):
- `FAL_AGENT_MODE` — Defaults to `mock`. Set to `live` explicitly only when approved fal credentials and credits are available.
- `FAL_KEY` (or `FAL_KEY_ID` + `FAL_KEY_SECRET`) — Server-only credential required **only** when `FAL_AGENT_MODE=live`.
- `FAL_AGENT_TIMEOUT_MS` — Optional local timeout in ms (clamped `1000..120000`). Note: timeouts do not cancel server execution.
- `SESSION_SECRET` — Required (`>=32` chars) in production; optional in dev (uses ephemeral CSPRNG secret per boot).

### API Routes (Phase 2 — Mock Default)
- `POST /api/session` — Initializes or recovers the signed `HttpOnly` session cookie; returns `{ session, mode, sdkVersion, credentialsConfigured, liveVerified }`.
- `POST /api/responses` — Submits a creative request or owned multi-turn refinement with atomic idempotency reservation and cross-origin/size guards.
- `GET /api/responses/[id]` — Polls an owned response snapshot and registers newly observed artifact ownership.
- `POST /api/responses/[id]/answer` — Validates and submits answers to pending clarification/approval requests with safe replay and `pending_submission` recovery.

All responses send `Cache-Control: no-store`. Pass `x-store-instance-id` from `POST /api/session` so server restarts return `409 RECOVERY_UNAVAILABLE` rather than re-submitting billable work. Cancellation endpoint, conversation history listing, and cost-summary routes remain deferred.

### Verification Commands
```bash
npm run verify:sdk   # Offline export check for @fal-ai/client@1.11.0-alpha.4 (zero network calls)
npm run typecheck    # tsc --noEmit
npm run lint         # eslint .
npm test             # vitest run
npm run build        # next build
```

## Important Notes
- **SDK pin:** Only `@fal-ai/client@1.11.0-alpha.4` exports the `agent` namespace (`1.11.0` latest and `1.11.0-alpha.6` do not). Do not upgrade unpinned.
- **No live verification yet:** No live fal requests (not even reasoning-only) have been made during Phase 1. Spending caps and `reviewBeforeGenerating` are approval prompts, not guaranteed hard financial limits.
