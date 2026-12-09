# Marketing Server Publishing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Lichty one reviewable posting panel with verified FB/IG server publishing, exact owner approval, durable schedules and actual receipts.

**Architecture:** Build on the deployed Sales service and the pairing boundary from the Sales employee plan. Store immutable media and revision-bound jobs server-side; execute provider writes through a durable journal with read-only reconciliation. Keep existing TikTok/YouTube desktop routes explicit.

**Tech Stack:** Node22.13+, SQLite, existing Meta v27.0 adapter patterns, Electron/TypeScript, React, node:test. No server image dependency: normalize images in the owner UI before upload and approval.

**Spec:** `docs/superpowers/specs/2026-12-08-sales-conversations-marketing-design.md`

## Global Constraints

- Depends on Task2 of `2026-12-08-sales-employee-conversations.md`; use its scoped pairing, fixed HTTPS origin and trusted owner IPC.
- Facebook Page844378828769093 and linked Instagram17841426572086528 only. Fresh identity and required permissions before external writes.
- Exact accounts, ordered media hashes, caption and Asia/Manila timing bind approval. Any edit invalidates approval.
- All/lahat still means Facebook, Instagram, TikTok and YouTube. FB/IG use the server; the other two retain verified desktop/browser prerequisites.
- No Ads/WhatsApp/personal/future-asset activation; preserve Messenger draft mode and current automations. No commit/push.
- No old package is reposted as a connectivity test. Obtain exact owner approval of a new public test package before publication.

## Review Focus

1. A timeout after upload or publish must not create a duplicate post on retry/restart.
2. Editing media/account/time after approval must stop the old job before any later write.
3. Public media fetch URLs must not expose customer/private files, permit path traversal or enable arbitrary URL fetches.
4. One failed platform must not hide another platform's actual publication receipt.
5. All must never be narrowed silently to the platforms currently connected.

### Task 1: Private media, revision-bound drafts and durable jobs

**Files:** Create service `src/marketing-store.mjs`, `src/marketing-media.mjs`, `test/marketing-store.test.mjs`, `test/marketing-media.test.mjs`; modify service `src/server.mjs`, `deploy/sales.logicatechnology.com.conf`.

**Interfaces:** `MarketingStore({db,tx,now})` exposes `saveDraft(expectedRevision,package)`, `approve(id,expectedRevision,hash)`, `claimDue()`, `checkpoint(attemptId,patch)`, `recordResult(attemptId,result)`, `cancel(id,revision)`, `list()`, `get(id)`. Package is `{taskId,caption,scheduledAt,destinations:[{provider,platformId}],media:[{id,sha256,mime,bytes}]}`. States: draft/approved/scheduled/processing/published/blocked/needs-verification/cancelled. Per-platform attempts persist separately. `MarketingMedia` exposes bounded upload/read/hash checks and expiring single-object public URLs.

- [ ] Write actual SQLite/filesystem tests for approval mutation, claim concurrency, restart recovery, traversal/symlink/type/size rejection and signed URL expiry.
  ```js
  assert.equal(store.get(id).approval,null); // after any package edit
  assert.equal(secondClaim,null);
  assert.equal(afterRestart.state,'needs-verification');
  assert.throws(()=>media.resolve('../config.json'),/invalid/i);
  assert.throws(()=>media.read(expiredGrant),/expired|invalid/i);
  ```
- [ ] Run new tests; confirm missing behavior fails.
- [ ] Implement transactional schemas using the existing db/tx, private data/media paths, immutable hash-addressed bytes, atomic upload staging and durable per-platform attempts. Bound100MiB per file,10 ordered items,250MiB per package; accept validated JPEG/MP4 only. Reject other formats with a specific preapproval conversion instruction. Signed media URLs are unguessable, hash-bound and at most1hour; create them only near a due attempt.
- [ ] Add fixed authenticated marketing draft/media/job routes. Pair scopes `marketing:draft`, `marketing:read` and `marketing:approve` must be explicitly chosen by the protected owner; a sales read token has none. Approval requires exact revision/hash and destination IDs; no client-supplied filesystem path, arbitrary URL or provider endpoint.
- [ ] Adjust body/time limits only for the bounded upload endpoint (Apache and Node); retain the256KiB webhook/config limit, ACME exclusion and private webroot separation. Test oversized/chunked requests and interrupted cleanup.
- [ ] Rerun new/full service tests and record evidence. No commit.

### Task 2: FB/IG provider worker and reconciliation

**Files:** Create service `src/marketing-providers.mjs`, `src/marketing-worker.mjs`, `test/marketing-worker.test.mjs`, `test/marketing-provider.test.mjs`; modify service `src/server.mjs`, `src/config.mjs`. Consult `src/main/socialProviders/meta.ts`, `publishing.ts` and current official Meta docs; do not copy the rejected nested account_type query.

**Interfaces:** `MarketingProviders.check(cfg)` returns exact FB/IG identity and scoped readiness. `upload(context)`, `publish(context)`, `reconcile(context)` use `{package,attempt,checkpoint,guard,media}`. `MarketingWorker.tick()` claims due approved work and resumes only recorded processing stages. Every write calls guard to verify approval, account, media hash and cancellation. `reconcile` performs reads only and never creates a replacement upload/post.

- [ ] Add provider-injected tests for photo/carousel/video/Reel stages, partial success, receipt read-back, token/identity change, cancelled approval, and ambiguous writes.
  ```js
  assert.equal(postWritesAfterRestart,1);
  assert.equal(uncertain.state,'needs-verification');
  assert.equal(result.facebook.state,'published');
  assert.equal(result.instagram.state,'blocked');
  assert.equal(writesAfterApprovalChanged,0);
  ```
- [ ] Run new tests and confirm failures before implementation.
- [ ] Implement Facebook feed/photo/video and Instagram media/container/media_publish adapters with supported media/count/processing requirements. Persist upload/container IDs immediately. Persist final publish intent before the external write, then confirm provider ID, exact account and canonical permalink/read-back. Uncertain writes are held for reconciliation; never blindly retry publication.
- [ ] Check selected accounts/permissions immediately before uploads/final publication. Cache only dated readiness; distinguish expired checks, missing grants and actual disconnected credentials. Server schedules survive desktop closure; stale overdue jobs require renewed owner review instead of unexpected late posting.
- [ ] Add fake-clock schedule and crash tests, full service tests, real read-only FB/IG identity/limit checks. No real publish yet. Record outputs and pending owner test package; no commit.

### Task 3: One Marketing panel, approval and live receipt

**Files:** Create `src/renderer/src/components/marketing/MarketingPanel.tsx`, `marketingPanel.css`, `src/shared/marketingJobs.ts`, `test/marketing-panel.test.cjs`, service `public/marketing.js`; modify native `AgentDetailPanel.tsx`, `SidebarTabs.tsx`, `SalesServerSettings.tsx`, `src/main/salesServerClient.ts`, `src/preload/index.ts`, service `public/app.js`, `public/index.html`, and existing `src/shared/officeRoles.ts` social awareness text.

**Interfaces:** Native bridge adds only fixed `marketingStatus/list/save/upload/approve/cancel/reconcile` methods with sanitized typed results; owner-only IPC and scoped server authorization from the Sales plan apply. Shared destination parsing reuses existing explicit-platform/All semantics. `<MarketingPanel />` renders the exact package and per-platform route/readiness/receipt; Lichty owns the execution route, other staff only report actual status.

- [ ] Test exact platform selection, immutable approval, preview order, duplicate click protection and partial-result display.
  ```js
  assert.deepEqual(selectDestinations('fb'),['facebook']);
  assert.deepEqual(selectDestinations('all'),['facebook','instagram','tiktok','youtube']);
  assert.equal(approveEnabledForEditedDraft,false);
  assert.equal(displayedReceipt,actualFacebookReceipt);
  ```
- [ ] Run the new tests and confirm failures, then implement account checkboxes, media/caption preview, Asia/Manila schedule and explicit Approve exact post action. JPEG normalization occurs before final preview/hash approval using the local image/canvas path, never after approval. Do not feed customer material into agent prompts.
- [ ] Show server FB/IG route and desktop-required TikTok/YouTube route separately. If a selected route is unavailable, leave its destination selected and show the precise blocker. Do not replace existing proven browser publishing silently; consolidate only actual per-platform receipts.
- [ ] Run affected native/service tests, `npm run typecheck`, `npm run build`; inspect native and protected-web panels at narrow/default/full widths. Perform autonomous ultra-review of actual auth/media/approval/recovery diff and fix confirmed findings.
- [ ] Prepare exact deploy/backup/restart commands targeting only Sales. Deploy reviewed extension only with existing authorization; verify strict HTTPS/401/ACME/Stream preservation, paired scope behavior and draft mode after restart.
- [ ] Present a concrete new test post with destination/account/media/caption/time. After explicit owner approval publish only that package, verify actual FB/IG receipts and visible content. Do not claim working posting from scopes or mocked tests. Keep public App Review and other-platform prerequisites explicit; record final source/deployed/live evidence. No commit.
