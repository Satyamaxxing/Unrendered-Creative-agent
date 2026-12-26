# unrendered. — One-Page Product & Engineering Write-Up

*Everything begins with imagination.* · **Imagined by you. Rendered by AI.**  
**Candidate:** Satyam Kumar (`Satyamaxxing`) · **Role:** Product Engineering Intern, GoStudio.ai  
**Stack:** Next.js 16.5.3 (App Router), React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.5, `@fal-ai/client@1.11.0-alpha.4` (exact pin), Vitest 5.1.2

## 1. User Problems Focused On
First-time users of AI creative tools hit three consistent friction points: (1) **blank-box paralysis** — not knowing how to phrase a visual brief, (2) **opacity and distrust** during 5–60s runs — wondering whether a request is stuck or billed twice on refresh, and (3) **dead-end recovery** — losing progress or silently triggering duplicate runs when a network call drops or a generation partially fails. Rather than shipping a cluttered model-selector dashboard, **unrendered.** focuses on getting a creator from an idea to a refined visual safely, calmly, and honestly.

## 2. Version 1 — What Ships Now
- **Editorial welcome & prefill-only starter studio:** Three product-editorial/brand starter cards populate an editable prompt (never auto-submit); framing chips explicitly note they append a prompt preference rather than guaranteeing dimensions.
- **Image-first conversational refinement:** Natural-language follow-ups carry `conversationId` and owned `artifactRef` IDs, while a gallery matte stage retains earlier takes, supports full-size lightbox preview (`Escape` closes), and offers truthful `Download` / `Open image` fallbacks.
- **Honest progress & human-in-the-loop controls:** Create-and-poll lifecycle shows real statuses (`Submitting`, `Queued`, `Generating`, `Waiting for input`, `Completed`, `Failed`, `Incomplete`) with an indeterminate bar and reported activities only — no invented percentages, ETAs, dimensions, or unsupported `Stop` button. Native clarification and approval forms are driven dynamically by `response.pendingInputs`, resolve opaque `target.item_id` values to `fal.operation.name`, verify live approvals against GoStudio's 6 permitted models before sending `approve`, and never auto-approve.
- **Reliability & duplicate-spend protection:** Fail-closed `mock` / `live` gateway boundary (`mock` default), HMAC-signed `HttpOnly` session ownership (covering responses, conversations, and referenced artifacts), namespaced idempotency keys (`gs:{op}:{sha256(sessionId)[:16]}:{sha256(clientKey)[:32]}`), atomic reservation with concurrent-request coalescing, `pendingSubmission` saved-answer retry, partial-failure artifact retention, and `409 RECOVERY_UNAVAILABLE` restart detection.

## 3. Version 2 — What Comes Next (Priority Order)
1. **Image, video & URL reference uploads** — Lets SMBs edit their actual product photos and match brand references instead of starting from text alone.
2. **Dedicated video generation workflows (with cost-confirm gate)** — Lets creators animate approved stills into ads and reels while warning about higher per-run video costs.
3. **Cross-device conversation history & user authentication** — Lets returning users safely access past chats and assets from any device.
4. **Reusable creative skills / studio presets** — Lets repeat users apply saved brand style recipes in one click.
5. **Model & aspect-ratio preference controls** — Lets power users tune speed, quality, and framing without cluttering the default flow.
6. **Plan preview/editing, cancellation route & SSE snapshot streaming** — Lets users inspect or cancel multi-step plans before spending credits and receive instant push updates.
7. **Dynamic OpenUI forms** — Supports richer generated forms beyond standard clarifications and approvals.
8. **Audio & 3D generation** — Expands the studio to voiceovers, music beds, and product turntables once visual workflows are proven.
9. **Production infrastructure (DB, rate limits, spend quotas, durable storage)** — Enables safe public multi-user deployment with hard cost caps and persistent asset URLs.

## 4. Key Trade-Offs & Honest Verification Status
- **Create-and-poll over SSE:** Because fal Agent yields atomic full snapshots (not token deltas), polling `GET /api/responses/[id]` every `1.2s` simplifies refresh recovery and avoids long-lived stream timeouts at the cost of ~1s update latency.
- **Single-process in-memory stores over a database:** Keeps local setup zero-dependency and fast while cleanly modeling restart failure (`RECOVERY_UNAVAILABLE`). Production would swap in Postgres/Redis + auth + rate/spend caps.
- **Truthfulness over prototype fidelity:** Removed Stitch prototype elements not backed by real SDK data (`65%`, `~6s left`, `1600×1200`, lamp-specific refinements, and `Stop` since `/cancel` is deferred).
- **Mock-verified vs. Live-verified:** Offline SDK exports (`20/20`), automated Vitest tests (`42/42`), production build, and browser flows are verified in **mock mode** (`₹0` personal spend). Real live end-to-end verification succeeded across **Phase 4B** (Turn 1 `fal-ai/flux/schnell`, settled exact `$0.003`) and **Phase 4D** (continuous 2-turn session: Turn 1 `fal-ai/flux/schnell` → Turn 2 `google/nano-banana-2.1/edit` on the same `conversationId`, both paused at the approval gate with green `Permitted model` badges, `Take 1` preserved alongside `Take 2`, lightbox open/`Escape` verified, cross-session GET `404`, total settled Phase 4D cost **`$0.048769919`** = `$0.003` + `$0.045769919`). **Live clarification forms, live error payloads, and provider-side blocking of non-permitted models remain unverified.** Mocked output is always visibly labeled and never presented as live generation.

## 5. What I Learned
1. **Never trust `latest` on alpha SDKs:** Inspecting unpkg `src/index.d.ts` across `1.11.0-alpha.0`–`1.11.0` revealed **only `1.11.0-alpha.4`** exports `agent`; unpinned `npm install` breaks compilation.
2. **SDK getters can vanish across JSON boundaries:** `AgentResponseView` defines `output_text`, `artifacts`, `final_artifacts`, and `pending_inputs` as non-enumerable getters dropped by `JSON.stringify()`, requiring explicit DTO mapping.
3. **Tests catch subtle protocol bugs:** HTTP integration tests exposed that mock polling cleared `fal.pending_submission` before retry; real-browser verification caught a composer-lock bug on partial failures that unit tests missed.
4. **Live testing always reveals real UX nuances:** Phase 4B showed fal keeps its pre-approval text after completion and puts the model name in `fal.operation.name` rather than `target.item_id`. Phase 4D multi-turn testing caught a second SDK quirk: `output_text` concatenates two separate `message` items with zero separator (`"light.Your edited"`), so rendering individual `dto.output` message entries cleanly separated Turn 2's pre-approval note from its post-approval comparison review.
5. **Prioritization beats feature count:** Honoring a tight prototype scope while making ownership, idempotency, and honest UX rock-solid delivered a far clearer product than half-built uploads, video, and auth.
