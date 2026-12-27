# unrendered. — One-Page Product & Engineering Write-Up

*Everything begins with imagination.* · **Imagined by you. Rendered by AI.**  
**Satyam Kumar (`Satyamaxxing`)** · Product Engineering Intern Assignment, GoStudio.ai  
**Live Preview:** `https://unrendered-lac.vercel.app` *(reviewer credentials provided separately)* · **Stack:** Next.js 16.5.3, React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.5, `@fal-ai/client@1.11.0-alpha.4` (pinned), Upstash Redis Free, Vercel Hobby

## 1. User Problem & Product Direction
First-time creators using AI studios hit three friction points: **blank-box paralysis**, **opacity and double-spend anxiety** during multi-second runs, and **dead-end recovery** when networks drop or runs partially fail. Instead of building a crowded model dashboard, **unrendered.** focuses on one calm, trustworthy workflow: start from a brief or prefill-only product-editorial card, watch honest progress, review paid actions before they run, and refine results conversationally while preserving earlier takes.

## 2. Scope & Prioritization
**Version 1 (Shipped):** Unified warm-parchment welcome (`ParticleAgent` + prefill-only starter/gallery references + clearly labeled Pexels motion references), `/login`, and active studio workspace; multi-turn refinement carrying `conversationId` and owned `artifactRef` IDs; gallery stage retaining takes with lightbox (`Escape` closes) and truthful `Download` / `Open image` fallbacks; create-and-poll progress (`Submitting` → `Completed` / `Failed` / `Incomplete`, no invented `%`, ETA, dimensions, or unsupported `Stop`); dynamic `pendingInputs` clarification/approval forms displaying SDK-reported cost estimates when available and verifying live `fal.operation.name` against GoStudio's 6 permitted models before approving; safe recovery (`pendingSubmission` replay, partial-failure retention, `409 RECOVERY_UNAVAILABLE`); production-enforced reviewer auth + Upstash-backed atomic idempotency and rate limits.

**Version 2 (Deferred, Priority Order):** (1) Image/video/URL reference uploads — *edit real product photos*; (2) Video workflows with cost-confirm gate — *animate approved stills safely*; (3) Cross-device history & user auth — *revisit chats anywhere*; (4) Reusable creative skills — *one-click brand style recipes*; (5) Model/aspect preference controls — *power-user tuning*; (6) Plan preview, `/cancel` route & SSE streaming — *instant updates & mid-run cancel*; (7) Dynamic OpenUI forms — *richer agent workflows*; (8) Audio & 3D — *voiceovers and turntables*; (9) Multi-tenant prod infra — *DB, hard spend quotas, CSP tuning, durable object storage*.

## 3. Architecture & Key Trade-Offs
- **Create-and-poll over SSE:** fal Agent emits complete atomic snapshots rather than token deltas; polling (`~1.2s`) simplifies refresh recovery and avoids stream timeouts at the cost of `~1s` latency.
- **Dual storage (`SharedStateStore`):** Retains in-memory adapters for zero-dependency offline dev/tests (`59/59` Vitest), while using a zero-dependency Upstash Redis REST adapter on Vercel Hobby with mode-isolated namespaces (`unrendered:mock:*` vs `unrendered:live:*`), atomic Lua `EVAL` idempotency and rate limits, and Redis `SET` ownership pipelines. Hosted environments fail closed (`503 STORAGE_UNAVAILABLE`) with zero silent fallback to memory.
- **Credit & model guardrails:** Live mode enforces `reviewBeforeGenerating: true` and checks `fal.operation.name` against GoStudio's 6 permitted models before live `approve` (never blocking declines). Because `preferredModels` only steers selection and in-memory/Redis limits cannot prevent account-level spend elsewhere, none of these are presented as hard billing caps.

## 4. Verification Status (Honest Distinction)
- **Offline & Mock-verified:** `verify:sdk` (`20/20`), `typecheck`/`lint` (`0` errors, `0` warnings), Vitest (`12` files / `59/59`), production build (clean on Vercel; local rebuild requires closing any running `next` server holding `.next`), and desktop/mobile browser E2E checks (`₹0` personal spend).
- **Upstash Redis Free:** Verified live across `10/10` Lua/REST checks (`50.9 ms` median `PING`), `9/9` two-instance `next start` checks (concurrent dedup, restart recovery, cross-session `404`, shared `429`, fail-closed `503`).
- **Real fal Agent API (local):** Two-turn workflow verified across Phases 4B + 4D (`fal-ai/flux/schnell` → `google/nano-banana-2.1/edit`, same `conversationId`, approval gates, `Take 1`/`2` switch, lightbox, cross-session `404`; total settled test-credit spend **`$0.051769919`**, `₹0` personal spend).
- **Hosted Vercel (`unrendered-lac.vercel.app`):** Configured in `live` mode with `FAL_KEY` secret (expires **January 2, 2027** — live requests after expiry fail closed with an auth error and never fall back to mock); zero-credit checks passed (`up_live_*`, `credentialsConfigured: true`, `401` unauth, `Secure` cookies). **No hosted generation call has been run yet.** Live clarify forms, live error payloads, provider-side non-permitted model blocking, and post-fix live D16 message separation remain unverified.

## 5. Key Learnings
1. **Verify alpha SDK exports:** Only `@fal-ai/client@1.11.0-alpha.4` exports `agent` — `latest` (`1.11.0`) does not.
2. **Map non-enumerable getters explicitly:** `JSON.stringify(view)` drops `output_text`, `artifacts`, `final_artifacts`, and `pending_inputs`.
3. **Real multi-turn runs expose real quirks:** Phase 4D caught that `output_text` concatenates separate `message` items with no separator (`"light.Your edited"`), fixed by rendering individual `dto.output` message entries.
4. **Prioritization beats feature count:** Solid ownership, idempotency, honest UX, and verified serverless reliability matter far more than half-built extras.
