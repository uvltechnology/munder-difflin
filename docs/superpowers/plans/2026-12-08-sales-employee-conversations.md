# Sales Employee Conversations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show actual Messenger conversations, unread state and next actions in the responsible Sales employee's workspace while the existing server continues independently.

**Architecture:** Extend the existing server queue rather than copy messages into local employee terminals. Pair the owner workstation with revocable, scoped credentials kept in the Electron main-process sealed store. Native panels read sanitized DTOs; protected owner controls and server worker retain their existing concurrency/receipt checks.

**Tech Stack:** Existing Node22.13+ service, node:sqlite, Electron/TypeScript, React, node:test. No new server dependency.

**Spec:** `docs/superpowers/specs/2026-12-08-sales-conversations-marketing-design.md`

## Global Constraints

- Current Page844378828769093, app1193011863682218; preserve draft mode and unapproved answer catalog.
- Lockon=inquiries, Feldt=quotes, Mileina=booking. Default new inquiries go to Lockon; actual selected answers determine subsequent role routing.
- Secrets stay server/main-side; customer content is text, never an employee command.
- Preserve existing draft/takeover/attachment/unknown-send/retention behavior and Stream services.
- Continue inline in the existing dirty logica/virtual-office checkout under the current GSD quick ledger; no commit/push.
- Source, build, service deployment and real Messenger activation are separate checks. No customer/tester sends without the exact authorization.

## Review Focus

1. An incoming message arriving while a thread is opened must stay unread if it was not displayed.
2. A role handoff or credential revocation between list and detail must refuse stale access.
3. A hostile server response, redirect or URL must not expose a paired credential or inject client content.
4. Polling must not erase an edited reply or silently discard a user action.
5. A server queue badge must not claim that a local CLI employee is running.

### Task 1: Durable employee queues and read acknowledgements

**Files:** Modify `services/messenger-sales/src/store.mjs`, `src/server.mjs`, `public/app.js`; create `src/queue-view.mjs`, `test/queue.test.mjs` inside that service.

**Interfaces:** `SalesStore.queue({role,cursor,limit})` returns `{conversations,total,nextCursor}`; each row includes `psid,role,state,owner,version,lastMessage,lastMessageAt,lastInboundSeq,seenInboundSeq,unread`. `SalesStore.markSeen(psid,displayedInboundSeq)` advances only to a real displayed incoming message. `queueDetail(store,psid,allowedRoles)` returns sanitized messages/draft/receipts or refuses cross-role access. Existing config secrets are excluded.

- [ ] Write tests using actual SQLite: ingest, mark displayed sequence, ingest another message at an older timestamp, restart, role handoff and attachment/unknown state.
  ```js
  assert.equal(afterOpen.unread,false);
  assert.equal(afterNewDelivery.unread,true);
  assert.equal(afterRestart.lastInboundSeq,afterNewDelivery.lastInboundSeq);
  assert.throws(()=>queueDetail(store,psid,['quotes']),/role/i);
  ```
- [ ] Run `node --test services/messenger-sales/test/queue.test.mjs`; confirm missing interface/failing behavior before implementation.
- [ ] Add transactional idempotent schema changes for read cursors; use a monotonic message sequence rather than timestamp acknowledgements. Preserve retention and existing migrations. Add role-filtered paging and shared browser/native owner read state.
- [ ] Add authenticated `POST /api/conversations/:psid/seen` with an explicit displayed sequence. Browser inbox adds role filters, latest-message/unread labels and preserves edits during refresh. Separate background refresh from mutation locks; do not silently drop clicks.
- [ ] Rerun the new tests and full service tests: all pass, including role routing and concurrent acknowledgement regression.
- [ ] Record exact changes/results in the existing quick progress ledger. No commit.

### Task 2: Revocable workstation pairing and fixed native bridge

**Files:** Create `services/messenger-sales/src/desktop-access.mjs`, `test/desktop-access.test.mjs`; modify service server/dashboard. Create `src/shared/salesServer.ts`, `src/main/salesServerClient.ts`, `test/sales-server-client.test.cjs`; modify `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/src/components/settings/SalesServerSettings.tsx`.

**Interfaces:** `DesktopAccess(db,now)` exposes `issuePair({label,roles,scopes})`, `redeem(code)`, `authorize(token,scope,role?)`, `revoke(deviceId)`. Pair codes are24hex/5minutes/single-use; tokens64hex/30days, hash-only server storage. Default scopes `sales:read`, allowed roles selected by owner; Marketing scopes are explicit additional grants in the next plan. `SalesServerClient` exposes `pair(code)`, `status()`, `queue(role,cursor?)`, `detail(role,psid)`, `markSeen(role,psid,seq)`, `disconnect()`. Fixed IPC mirrors only those methods and never exposes credentials or arbitrary HTTP paths.

- [ ] Add pairing/API tests and main-process transport tests.
  ```js
  assert.throws(()=>access.redeem(consumedCode),/invalid|expired/i);
  assert.throws(()=>access.authorize(readToken,'marketing:approve'),/scope/i);
  assert.throws(()=>access.authorize(revokedToken,'sales:read'),/invalid|revoked/i);
  assert.equal(credentialReturnedToRenderer,false);
  assert.equal(followedRedirect,false);
  ```
- [ ] Run new tests and confirm failures before implementing.
- [ ] Implement admin-authenticated pair issuance/revocation; unauthenticated redemption is rate-limited and accepts only a valid one-time code. Narrow credentials cannot use `/api/state`, config, secrets or admin routes. Add exact scoped `/api/desktop/status`, `/api/desktop/roles/:role/conversations`, detail and seen endpoints.
- [ ] Pin production HTTPS origin to `https://sales.logicatechnology.com`; injected loopback transport is test-only. Reject credentials/userinfo/query/fragment origins, redirects, unbounded responses and unknown shapes;20second timeout and1MiB response cap. Use `integrations.setSecret/getSecret/deleteSecret` with an app-only reference, bound to the exact origin. Restrict IPC to the trusted main-frame office window via the existing `browserOwner` pattern.
- [ ] Add private pairing field/settings with clear paired/unpaired/error status. Copy code only from the protected inbox; renderer input is cleared after IPC and never stored in localStorage. Add protected-web conversation deep links for explicit owner replies/takeover; no read token can send.
- [ ] Run new tests plus node/web typechecks. Record results; no commit.

### Task 3: Native employee conversation panels and live verification

**Files:** Create `src/renderer/src/components/sales/SalesConversations.tsx`, `salesConversations.css`, `src/renderer/src/hooks/useSalesInbox.ts`, `test/sales-conversations-ui.test.cjs`. Modify `AgentDetailPanel.tsx`, `SidebarTabs.tsx`, `AgentCard.tsx`, `AgentStrip.tsx`, `src/renderer/src/store/store.ts` and Settings Sales overview only where needed.

**Interfaces:** `<SalesConversations role="inquiries|quotes|booking|all" />`; `useSalesInbox(role)` returns `{connection,lastVerified,rows,detail,unread,error,refresh,open,markSeen}`. Sales-only Client conversations tab maps through canonical `officeRoleOf`; non-Sales employees retain their existing tabs. Aggregate badges say Server inbox and do not change PTY/AI health.

- [ ] Add tests for role/tab mapping, safe text, out-of-order request completion and stale/offline state.
  ```js
  assert.equal(panelRole('Lockon'),'inquiries');
  assert.equal(panelRole('Marina'),null);
  assert.equal(renderedDraftLabel,'For review');
  assert.equal(staleSnapshot.connected,false);
  assert.equal(localCliStatusAfterServerReply,localCliStatusBefore);
  ```
- [ ] Run new UI/model tests and confirm the missing behavior fails.
- [ ] Implement list/detail/unread/next-action UI, keep visible last-verified time and original data on a failed refresh. A displayed detail sequence is acknowledged explicitly; a stale role response cannot replace a newer selection. Preserve terminal contents and unrelated tabs.
- [ ] Run service tests, `node --test test/sales-server-client.test.cjs test/sales-conversations-ui.test.cjs`, `npm run typecheck`, `npm run build`. Inspect actual native Sales panels at narrow/default/full width and paired/revoked/offline states.
- [ ] Review the actual security/data-integrity diff via autonomous ultra-review before deployment. Back up consistent server state with only Sales stopped; deploy only reviewed Sales files, start only logica-sales, recheck health/auth/Stream preservation. Do not activate automatic replies.
- [ ] With owner input, receive a real developer/tester message, verify it in the matching role panel, test unread/read and takeover. Only after exact reply approval send one reply and record its actual Meta ID. Public App Review remains an independent gate. Record pending steps honestly; no commit.
