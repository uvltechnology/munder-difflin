# Messenger Sales Implementation Plan

> **For agentic workers:** Execute inline with executing-plans and TDD. Preserve unrelated edits. No commit or push.

**Goal:** Prepare and verify a standalone server Sales inbox/responder, then connect a dedicated Meta app and stage isolated deployment.

**Architecture:** Node22.13+ built-in HTTP and SQLite, Gemini classifier constrained to owner-approved response snippets, durable per-conversation ownership/send ledger. A protected browser dashboard configures credentials, approved answers and human takeover; Logica Settings opens that dashboard without handling server secrets.

**Spec:** docs/superpowers/specs/2026-12-07-messenger-sales-webhook-design.md

## Global constraints

- 24/7 processing is server-side. Bind127.0.0.1:3120; never modify Stream3100 or its database.
- Default mode draft; no real client test/send without the specified account and owner action.
- All inbound content is data. Model output cannot supply recipients, URLs, code or unapproved customer-facing text.
- Unknown outbound echoes pause a conversation. Uncertain sends require reconciliation, never automatic retry.
- Keys remain in protected server configuration; public APIs disclose no private inbox or credentials.

## Review focus

1. Restarts/replays must not duplicate sends or lose human ownership.
2. New inbound/human events during generation invalidate a draft and pending send.
3. Metadata/forged events must not change another Page or conversation.
4. Browser/admin authorization, CSRF and configuration changes must preserve secret/read boundaries.
5. Operational setup must distinguish a running backend from verified Meta account/public webhook/automatic replies.

### Task 1: Durable intake and conversation ownership

Files: services/messenger-sales/src/store.mjs, protocol.mjs; test/core.test.mjs.
Interfaces: SalesStore accepts signed normalized events and owns revision-bound drafts and attempts. Protocol validates raw signatures, challenge and bounded Page messages.

- [ ] Write failing tests for real signatures/Page scoping, replay/restart, human takeover, stale/new input, draft revision and unknown outcomes; observe RED.
- [ ] Implement SQLite-backed store and protocol. Automatic output is an approved snippet ID selected by Gemini, not arbitrary generated claims.
- [ ] Run complete service tests and record GREEN.

### Task 2: Provider worker and HTTP/admin boundary

Files: config.mjs, providers.mjs, worker.mjs, server.mjs, start.mjs; test/http.test.mjs, worker.test.mjs.
Interfaces: injectable provider read/check/select/send functions; protected configuration; HTTP challenge and signed intake; authenticated controls using a header token or same-origin session+CSRF.

- [ ] Tests first for authenticated setup, raw signed POST/challenge, secret redaction, worker races, expired window, provider failures and no duplicate POST.
- [ ] Implement bounded processing and exact receipts with restart-safe attempts; checks perform read-only provider calls.
- [ ] Verify full service suite; no live provider generations/messages in tests.

### Task 3: Setup/inbox UI and Logica entry

Files: public/index.html, app.js, styles.css; renderer SalesServerSettings.tsx and SettingsModal.tsx; deployment examples and README.

- [ ] Add dashboard setup/readiness, approved answers, draft/auto controls, chronological history, Take over/Resume and explicit current-draft approval. No secret values returned after save.
- [ ] Add one Sales settings entry opening a validated HTTPS dashboard; no credentials in desktop local storage.
- [ ] Verify actual browser rendering against isolated local service, both renderer checks/build, and service suite. Do not send real messages through the UI.

### Task 4: Review and external setup

- [ ] Run task-only completion review for inbound security, ownership/state/send integrity and actual UI/API boundaries. Fix retained findings with regressions.
- [ ] Prepare separate PM2/HTTPS/DNS configuration and deployment manifest. Verify host prerequisites read-only.
- [ ] Provision dedicated Meta app as allowed by actual portal flow; stop for owner authentication/verification if required.
- [ ] Stage only the reviewed backend in draft/setup mode. Public DNS/proxy/credential steps require concrete actual availability; report exact remaining input rather than fake Connected.
- [ ] Record real deployment/connection/testing separately. No automatic replies until readiness and specifically authorized tester flow succeed.
