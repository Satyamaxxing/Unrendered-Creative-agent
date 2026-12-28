# unrendered. — One-Page Product & Engineering Write-Up

*Everything begins with imagination.* · **Imagined by you. Rendered by AI.**  
**Satyam Kumar (`Satyamaxxing`)** · Product Engineering Intern Assignment, GoStudio.ai  
**Live:** [https://unrendered-lac.vercel.app](https://unrendered-lac.vercel.app) *(reviewer login required)* · **Demo (`4:34`):** [https://youtu.be/FNef9T7JxMk](https://youtu.be/FNef9T7JxMk) · **Repo:** [Unrendered-Creative-agent](https://github.com/Satyamaxxing/Unrendered-Creative-agent)

## 1. User Problem & Product Direction
First-time creators using AI studios run into three consistent problems: **blank-box paralysis**, **opacity and double-spend anxiety** during multi-second runs, and **dead-end recovery** when networks drop or tasks partially fail. Instead of building a crowded model dashboard, **unrendered.** focuses on one calm, trustworthy workflow: start from a plain-language brief or prefill-only product-editorial reference, watch honest progress, review proposed live generations before they execute, and refine results conversationally while keeping earlier takes intact.

## 2. Why Image-First Over Video & V1/V2 Prioritization
Video generation is exciting, but building it well inside a 1–2 day product-engineering budget would have diluted the core loop. Compared to stills, video runs are significantly **slower to iterate on**, carry **higher per-run credit cost** (raising mistake/retry risk on a small test budget), and require extra duration/aspect/cost-confirm UX. Product photography and conversational still-image editing also align directly with GoStudio's core use case and let a first-time user reach a genuinely useful result—and refine it—within seconds.

**Version 1 (Shipped):**
- Unified warm-parchment UI across minimal `/login` (placeholders + password toggle, zero pre-login WebGL), interactive `/` hero (`ParticleAgent` with static SVG fallback & reduced-motion support, prefill-only starters/gallery, `Studio Mode` / `Agent Status` / account controls, clearly separated static Phase 4D showcase and illustrative Pexels motion references), and conversational workspace.
- Multi-turn image generation and editing (`conversationId` + owned `artifactRef` IDs), preserved take history, lightbox (`Escape` closes), and truthful `Download` / `Open image` fallbacks.
- Honest create-and-poll progress (no invented `%`, ETA, dimensions, or unsupported `Stop`), dynamic `pendingInputs` clarification/approval forms with live `fal.operation.name` allowlist checking, `pendingSubmission` replay, partial-failure retention, and `409 RECOVERY_UNAVAILABLE` reset safety.
- Production-enforced reviewer auth (`HttpOnly`/`SameSite=Lax`/`Secure` HMAC cookies) and atomic Upstash Redis idempotency, ownership, and rate limits.

**Version 2 (Deferred, Priority Order):** (1) *Image/video/URL reference uploads* — edit real product photos; (2) *Video workflows with cost-confirm gate* — animate approved stills safely; (3) *Cross-device history & user accounts* — revisit threads anywhere; (4) *Reusable creative skills* — one-click brand style recipes; (5) *Model/aspect controls* — power-user tuning; (6) *Plan preview, `/cancel` route & SSE streaming* — instant updates and mid-run abort; (7) *Dynamic OpenUI forms* — richer agent interactions; (8) *Audio & 3D* — voiceovers and turntables; (9) *Multi-tenant prod infra* — DB, durable storage, hard billing quotas, and CSP tuning.

## 3. Architecture & Engineering Trade-Offs
- **Create-and-poll (`~1.2s`) over SSE:** fal Agent yields complete atomic snapshots rather than token deltas; polling makes refresh recovery simple and avoids serverless stream timeouts at the cost of `~1s` update latency.
- **Explicit DTO mapping & per-message rendering:** `@fal-ai/client@1.11.0-alpha.4` defines derived getters (`output_text`, `artifacts`, `final_artifacts`, `pending_inputs`) as non-enumerable, dropped by `JSON.stringify()`. `dto.ts` reads every getter explicitly, and `extractAssistantMessages()` renders individual `dto.output` message items so separate replies are never glued together.
- **Zero-dependency dual storage (`SharedStateStore`):** In-memory adapters power zero-setup local dev and Vitest (`56/56`), while Vercel Hobby uses Upstash Redis Free over stateless HTTPS REST + atomic Lua `EVAL` scripts (idempotency reservations, stale `in_flight` CAS recovery, rate windows) with mode-isolated namespaces (`unrendered:mock:*` vs `unrendered:live:*`). Hosted deployments fail closed (`503 STORAGE_UNAVAILABLE`) with zero silent fallback to memory.
- **Cost awareness & model guardrails:** `FAL_AGENT_MODE` defaults to `mock` locally (`₹0` spend). Live mode forces `reviewBeforeGenerating: true`, steers text-to-image to `fal-ai/flux/schnell`, and verifies `fal.operation.name` against GoStudio's 6 permitted models before live `approve` (never blocking declines). Because `preferredModels` only steers selection and rate limits (`12/hr` session, `25/hr` global) cannot cap external account spend, none are presented as hard billing limits. The provided test key expires **January 2, 2027**; post-expiry requests fail closed with an auth error and never fake mock output.
- **Honest asset provenance:** The four Pexels video clips in `#motion` ([`MOTION-ASSETS.md`](MOTION-ASSETS.md)) and starter/editorial photos are **illustrative references**, distinct from real Phase 4D outputs (`ceramic-mug-take-{1,2}.webp`).

## 4. Verification Status
- **Offline / Mock-verified:** `verify:sdk` (`20/20`), `typecheck` (`0`), `lint` (`0` errors; `4` warnings from an untracked local hook file), Vitest (`11` files / `56/56` in `853ms`, forced mock mode, `0` fal calls).
- **Upstash Redis Free:** `10/10` Lua/REST checks (`50.9 ms` median `PING`) + `9/9` two-instance `next start` checks (`PROGRESS.md`).
- **Local live fal Agent API (Phases 4B + 4D):** Verified `fal-ai/flux/schnell` (`$0.003` settled) → `google/nano-banana-2.1/edit` (`$0.045769919` settled); cumulative test-credit spend **`$0.051769919`**, `₹0` personal spend.
- **Hosted Vercel (`unrendered-lac.vercel.app`, `dpl_72pvVgHzJYd41AXb3zX4xw2pwARe`):** Zero-credit smoke checks passed (`up_live_*`, `credentialsConfigured: true`, `401` unauth, `307 /login`, `Secure` cookies).
- **YouTube demo (`4:34`, [youtu.be/FNef9T7JxMk](https://youtu.be/FNef9T7JxMk)):** Visibly demonstrates sign-in, `fal-ai/flux/schnell` Take 1 generation (`$0.003` prompt estimate), and `google/nano-banana-2.1/edit` Take 2 refinement (`$0.048956762` prompt estimate). Because the browser address bar is cropped out, hosted origin is not independently verified from the video frames alone.
- **Still unverified:** Live clarification forms, live error payloads, provider-side non-permitted model blocking, and post-fix live D16 two-message separation.

## 5. Key Learnings
1. **Verify alpha SDK packages directly:** Only `@fal-ai/client@1.11.0-alpha.4` exports `agent` — `latest` (`1.11.0`) does not.
2. **Never trust `JSON.stringify()` on SDK views:** Explicit DTO extraction avoids silently dropping derived artifacts and pending inputs.
3. **Real multi-turn runs uncover real edge cases:** Phase 4D surfaced `output_text` concatenating separate messages with no separator, fixed cleanly via `dto.output`.
4. **Prioritization and honesty beat feature count:** Solid idempotency, ownership, failure recovery, and clear provenance make a small V1 far more credible than unverified extras.
