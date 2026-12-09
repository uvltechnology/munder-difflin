# Direct Social Connections and Worker Publishing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Primary tracking remains GSD; execute inline in this session. Do not spawn implementation agents or commit without user authorization.

**Goal:** Show verified social account connections in Logica, then let Lichty publish the exact owner-approved revision at its scheduled time.

**Architecture:** Deliver two dependent slices: account connection/identity verification, then guarded worker publication. Keep provider transport, secret storage, owner approval and scheduling distinct. Reuse sealed secrets, the trusted owner IPC boundary, worker broker identities, Triggers, Questions and Reports. No Metricool, paid scheduler or fake connection state.

**Tech Stack:** Existing Electron/Node/TypeScript, React, Node test runner and official HTTPS provider APIs; no new general OAuth/publishing gateway dependency.

**Spec:** `docs/superpowers/specs/2026-12-06-direct-social-connections-design.md`, approved by the owner on 2026-12-06.

## Global constraints

- Existing dirty checkout and D: office/profile remain intact; no source commit, push, deployment, account conversion, public callback deployment, app-mode change or restart without separate applicable authorization.
- All four supplied identities are destination hints only. Connected requires a fresh identity/scope test, never URL presence, a stored secret, Auto: running, an avatar or a submitted assignment.
- No Metricool. Lichty owns scheduling/posting. Use Asia/Manila. Exact revision, destinations and time must be owner-approved.
- TikTok public posting remains blocked until an eligible approved client exists; no browser-bot workaround or private upload disguised as public success.
- Natural voice auditions are reviewed before a complete video. Existing Windows test speech remains diagnostic, not production approval.
- First live checks are read-only. No test post or upload without an approved exact package.

## Review focus

1. Wrong identity or missing publish scope must remain limited/unverified; it must never show full readiness.
2. Stale/cross-provider/replayed OAuth callbacks must not save credentials or change selected identities.
3. Tokens, refresh failures and provider error payloads must not leak through renderer, logs, reports or prompts.
4. File/metadata/destination/time changes after approval must prevent a scheduled write.
5. Closed/sleeping app, duplicate wakeups and uncertain upload outcomes must not cause surprise or duplicate public posts.

## File boundaries

- `src/shared/socialConnections.ts`: public types, provider capabilities, readiness derivation and input guards.
- `src/main/socialConnections.ts`: injectable connection service, identity verification and redacted public views.
- `src/main/socialOAuth.ts`: short-lived transaction state/callback handling and provider authorization plans; no renderer token handling.
- `src/main/socialProviders/meta.ts`, `youtube.ts`, `tiktok.ts`: provider-specific OAuth/identity/media transport; TikTok returns explicit capability limits until eligible setup.
- `src/main/socialSecrets.ts`: reuse sealed storage with provider/account-bound secret uses.
- `src/main/socialIpc.ts`: trusted owner operations, wired minimally in `src/main/index.ts` and `src/preload/index.ts` / `index.d.ts`.
- `src/renderer/src/components/integrations/SocialConnections.tsx`: connection cards, setup needs, official login, test/reconnect/disconnect and visible verification results; mount from `IntegrationsScreen.tsx`.
- `src/shared/socialPublishing.ts`: immutable package/revision hashing and valid public post states.
- `src/main/socialPostStore.ts`: durable atomic job/approval/receipt transitions under app data, outside worker-writable briefs.
- `src/main/socialPublisher.ts`: guarded per-platform dispatch/reconciliation, identity/scope recheck and receipt handling.
- `src/main/socialSchedules.ts`: existing Triggers adapter, due/overdue/cancelled dispatch behavior.
- `src/renderer/src/components/SocialPostReview.tsx`: trusted owner revision approval/schedule/cancel actions, integrated with existing Reports/Questions surface.
- Focused tests: `test/social-connections.test.cjs`, `social-oauth.test.cjs`, `social-ipc.test.cjs`, `social-publishing.test.cjs`, `social-schedules.test.cjs`.

## Slice A — verified account connection

### Task 1: Connection state and sealed storage

**Interfaces:** `SocialProvider = 'facebook'|'instagram'|'youtube'|'tiktok'`; `SocialConnectionView` contains provider, platformId, handle/name, accountType, connectionState, canPublishPublicly, verifiedAt, expiresAt and sanitized blockers, with no secret fields. `SocialConnectionsService.list()`, `.test(provider)`, `.disconnect(provider)` return redacted results. `SocialSecretStore` exposes main-only get/set/remove bound to provider and account, reusing `createSealedStore`.

- [ ] Write failing tests: supplied four URLs alone remain Not connected; stored credentials without a test remain Unverified; missing scopes give Limited; provider-ID mismatch refuses connection; expired/revoked credentials give Needs reconnection; TikTok unaudited access cannot produce `canPublishPublicly:true`.
- [ ] Run `node --test test/social-connections.test.cjs`; confirm failures concern missing behavior.
- [ ] Implement public guards, injectable clock/transport/storage and sealed secret adapter. Store only redacted metadata outside the sealed store; old generic integration records are not silently migrated/granted.
- [ ] Run the focused test and node typecheck; ensure exact secret sentinel strings never appear in serialized public views/errors.

### Task 2: Official login transaction and identity adapters

**Interfaces:** `startSocialAuthorization(provider, setup): Promise<{transactionId, authorizationUrl, expiresAt}|{setupRequired:string[]}>`; `completeSocialAuthorization(transactionId, callback): Promise<SocialConnectionView>`; `testSocialIdentity(provider, credential): Promise<VerifiedIdentity>`. HTTP requests use injected transport, fixed official hosts and sanitized error codes. Setup includes user-configured client app identity and registered callback, not embedded universal app credentials.

- [ ] Confirm current official OAuth/scopes/callback requirements before fixing provider request constants. Google desktop uses PKCE and an ephemeral loopback listener bound to 127.0.0.1. Meta must use the registered supported callback/product configuration; do not silently open a public listener or deploy a callback service. If required app/callback configuration is unavailable, return exact Setup required fields and stop that provider login, while the remaining cards work.
- [ ] Write failing tests for random single-use state, PKCE verification where supported, provider binding, five-minute expiry, denied consent, replay, malformed/oversized callback, wrong redirect and mismatched expected identity; no credential saved on any failed path.
- [ ] Implement the short-lived transaction/callback service. Open official system-browser authorization only after setup validates. Google scopes and Meta products must match current documented identity/publishing access; scope tests pin the verified constants after the documentation step.
- [ ] Implement Meta Page + Instagram Professional identity checks and YouTube channel identity. TikTok shows its eligible-client setup/limited state honestly; do not request or imply approved public access without evidence. Reject personal Facebook/unsupported Instagram account types with actionable copy.
- [ ] Run `node --test test/social-oauth.test.cjs test/social-connections.test.cjs`. First live checks use actual owner authorization and read identity only; record platform ID, scope/capability and verification time without tokens. Platform login/app setup that requires owner action remains a visible blocker, not synthetic success.

### Task 3: Owner UI and IPC

**Interfaces:** owner-only `social:list`, `social:setup`, `social:connect`, `social:test`, `social:disconnect` handlers; preload methods return `SocialConnectionView`/setup requirements. No general token getter IPC. Agent broker tokens cannot call these owner routes.

- [ ] Write failing tests for owner sender validation, unexpected origin rejection, secret-free IPC results, safe official authorization URL validation, cancellation and failed-test preservation.
- [ ] Implement isolated handlers and minimal main/preload wiring. Preserve existing unsaved Settings drafts/leave guards. Connection operations must not bypass the Settings Save model: app-client configuration is staged until Save; Connect/Test results are explicit immediate operations and clearly labelled.
- [ ] Add Social accounts cards in Integrations: configured target, Not connected/Setup required/Connecting/Connected/Limited/Needs reconnection, actual name/handle, last tested, required setup, Connect/Test/Reconnect/Disconnect. Never show a false positive while requests are pending or failed. TikTok explains the public-posting limit and offers no fake ready button.
- [ ] Run node/web typechecks and focused tests. Native verify all four initial cards, denied/no-setup behavior and persisted verified identity after reconnect/reopen. No test publishing. This slice is complete only as a functional connection UI/service; actual accounts still require their provider setup and owner login.

## Slice B — owner-approved work executed by Lichty

### Task 4: Immutable package, approval and durable job state

**Interfaces:** `SocialPostPackage` contains local realpath-contained media paths plus SHA256, full caption/title/cover, destination provider/platform IDs, visibility/disclosures and `scheduledAt`/`timezone`. `revisionHash(package)` hashes canonical publish fields and source bytes. `approveSocialPost(ownerContext, package)` creates a trusted approval; `requestSocialPost(agentContext, approvalId)` accepts only Lichty's registered ID. `SocialPostStore` owns atomic compare-and-transition plus per-platform attempt IDs/receipts.

- [ ] Write failing tests for changed video/cover bytes, caption/title, destination, visibility or time invalidating approval; forged worker approval/identity rejected; stale approval/revision rejected; malformed/missing/symlink-escaped source refused; concurrent claim single-flight; corrupted state fails closed without deleting evidence.
- [ ] Implement durable atomic records under app data, not worker-writable `publishing/accounts.json` or job drafts. Retain approval timestamps, owner source, exact revision and destination; redact credentials. Existing hand-authored draft queue is importable only as an unapproved draft after validation.
- [ ] Run `node --test test/social-publishing.test.cjs`; no live write in this task.

### Task 5: Guarded provider dispatch and receipts

**Interfaces:** `publishApprovedPost(jobId, requester)` revalidates approval, account ID/scope, schedule/cancellation and media hash before an external write; `reconcileSocialAttempt(jobId, provider)` inspects saved provider upload/post IDs before retry. Each destination has its own state; no batch-level fabricated success.

- [ ] Write failing mocked transport tests for wrong worker, disconnected/limited account, cancelled/changed job, expired token, partial platform success, processing response, missing receipt, timeout after accepted upload, resumed upload and duplicate dispatch. Assert no write when any precondition fails, and no second create while an outcome is uncertain.
- [ ] Implement official provider upload/publish transport after current documented media endpoints/requirements are pinned in its adapter tests. Use resumable uploads where supported, bounded processing checks and persisted IDs. Unknown outcomes become Needs reconciliation; failed platforms do not undo successful posts. TikTok ineligible/unaudited public posting is Blocked, not a fallback browser action.
- [ ] Add a restricted broker route keyed to Lichty's registered identity. Keep refresh/access secrets main-only. Run focused tests and required security completion review before any approved live post.

### Task 6: Scheduling and owner review UI

**Interfaces:** `scheduleApprovedPost(approvalId, when)` persists exact time/destinations; `handleDueSocialPost(jobId, now)` requests Lichty's approved work once via existing Triggers; `cancelSocialPost(jobId)` atomically prevents unstarted external writes. Overdue jobs after app-offline/sleep require owner confirmation by default.

- [ ] Write failing tests for Asia/Manila conversion, missing date/time, clock changes, repeated trigger delivery, app restart, overdue hold, cancellation versus claim, partial receipts and attempts interrupted while uploading. Due jobs never equate an agent-message dispatch with a successful post.
- [ ] Implement the existing Triggers adapter and visible worker handoff. Do not run an unbounded polling agent or independent hidden scheduler. Persist due jobs/reconciliation state and show app-running requirements.
- [ ] Integrate readable post review into Reports/Questions: exact preview/copy/destinations/time, Approve and schedule, Request changes, Custom feedback, Cancel, status per destination, actual ID/link or blocker. Preserve report archive and memory behavior. Do not save unapproved copy as an approved business fact.
- [ ] Run `node --test test/social-schedules.test.cjs test/social-publishing.test.cjs`; native exercise approval invalidation, scheduled/overdue/cancelled state using deterministic test transport. No public post until separately approved exact content.

### Task 7: End-to-end verification and handoff

- [ ] Run all new focused tests, existing office workflow/integration regressions, both typechecks and production build. Review only actual task deltas and preserve unrelated dirty edits.
- [ ] Run completion ultra-review on OAuth, credentials, owner approval, worker scoping, durable job integrity, duplicate/uncertain outcomes and overdue behavior; fix/recheck real findings.
- [ ] Verify native account identities after owner login; do not change client app type/mode or claim publishing access from a login alone. If setup/audit prevents a platform, retain exact actionable blocker and continue other authorized providers.
- [ ] Present a concrete real post package for owner approval before any live upload/publication. After a live authorized test, inspect provider receipt/URL and record exact destination; no claim of SEO reach from upload success.
- [ ] Update readable in-app setup/results and GSD state, with separate source/build/activation/account connection/publishing evidence. No automatic app restart or Git publication.

## Self-review and execution

Every approved spec section maps to one of Tasks1–7. The five review-focus conditions have explicit failing-test steps. Setup requirements and platform limits are represented as states, never hidden placeholders or promises of external access. Provider request constants are deliberately pinned only after current official documentation/registered client configuration is inspected; missing external configuration must block only that provider, not produce a simulated login.

Native/inline execution is recommended: these tasks share a small set of state/secret/approval interfaces, and it avoids fresh implementation contexts per task. A fresh completion review remains mandatory. The owner must review this written plan before product implementation; the earlier spec approval is preserved and is not requested again.
