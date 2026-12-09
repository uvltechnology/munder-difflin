# Logged-in Browser MCP Implementation Plan

Current completion record: see VERIFICATION.md and SUMMARY.md. The original checklist below records the earlier implementation stage; later owner-approved restart, live Gemini checks and UI follow-ups supersede its pending notes.

Goal: one app-owned Chrome MCP session, shared with explicitly granted Lichty, with a verified Connected indicator.

Architecture: newline JSON-RPC stdio MCP client in Electron main; capability-authenticated broker facade exposed as a bundled stdio server to workers. Connect through the installed compatible Playwright MCP extension to Chrome Default. No cookies or passwords leave Chrome. Gemini per-worker settings receive the same selected MCP servers and retain existing hooks.

Spec: docs/superpowers/specs/2026-12-06-logged-in-browser-mcp-design.md.

Execution: existing GSD quick, inline; user approved written design and explicitly instructed implementation on December 6. That instruction supersedes another execution-approval pause. Preserve dirty checkout and D: office. No commit/push/deploy or automatic office/worker restart.

## Constraints and review focus

- Connected requires successful browser_tabs probe, never toggle/process/initialize alone; stale checks and process death clear it.
- Worker identity comes from broker capability; browser access requires an explicit per-agent grant. Connect grants only the registered Lichty requested by owner.
- Filter out arbitrary evaluation/code/network/browser-install tools; ordinary visible UI only. No token in renderer/config/logs.
- Chrome confirmation and login/CAPTCHA are owner steps; show waiting/error/login state. Account labels require visible identity evidence and remain distinct from transport.
- Queue shared-session calls and reject stale completion after disconnect/reconnect. Malformed, oversized and timed-out transport messages fail closed.

## Task 1 — transport and session lifecycle

Create src/main/mcpStdio.ts, src/main/browserSession.ts, src/shared/browserSession.ts; test/browser-session.test.cjs and fixtures.

- [ ] Write failing tests for real child initialization/probe, no fake green, exit/timeout/malformed output, serialized calls and stale completions.
- [ ] Implement McpStdioClient.start/request/notify/close with capped buffers, request deadlines and lifecycle errors.
- [ ] Implement BrowserSession.connect/check/disconnect/status/tools/call/checkAccount; one client, epoch guard and filtered visible tools; account parser fails to unknown without visible identity evidence.
- [ ] Run tests to green.

## Task 2 — authenticated shared worker facade

Modify src/main/integrationBroker.ts; create resources/browser-mcp.cjs. Test real broker auth, per-agent grant denial, spoofed identity and stdio helper relay. Add bundled resource to packaging/core paths.

- [ ] Write failing broker/facade tests; absent tokens401, non-granted403, bad operations400, retired API404; worker-supplied actor ignored.
- [ ] Add capped POST /browser/mcp route; resolve worker only from token; forward filtered methods to the session. Do not expose connect/config/disconnect through worker route.
- [ ] Implement dependency-free stdio worker facade reading loopback capability from AGENT_DIR/.broker or env without printing it; reject non-loopback destination, cap messages/timeouts, no replay of writes.
- [ ] Run tests to green.

## Task 3 — engine and main wiring

Modify src/main/hive.ts, src/main/index.ts, src/shared/mcpCatalog.ts. Create pure src/main/workerMcp.ts for selected-server assembly and test it in test/browser-worker.test.cjs.

- [ ] Test Gemini hooks/settings preservation and explicit write consent before changing wiring.
- [ ] Resolve browser-session catalog entry to bundled facade under actual Node (Electron fallback run-as-node); merge selected MCP into Gemini per-agent system settings.
- [ ] Main owns BrowserSession, finds compatible installed MCP, persists only enabled/profile, grants registered Lichty, binds IPC, scopes broker calls and closes on home change/reset/quit. Reconnect checks actual browser.
- [ ] Verify auth/settings globals unchanged; run focused tests/typecheck.

## Task 4 — indicator and operating instructions

Create src/renderer/src/components/BrowserSessionCard.tsx; modify McpDefaultsSettings.tsx and preload. Extend bundled capabilities/video-production instructions.

- [ ] Verify rendered states in isolated Electron: not configured, connecting, waiting, connected with time/profile, account needs login, disconnect and error; old preload cannot show green.
- [ ] Connect/Check/Disconnect and Check account buttons call main; poll status without fabricating readiness. Show Lichty grant/session observation separately. User copy excludes transport implementation details.
- [ ] Keep exact content review before posting, stop on login/account mismatch/ambiguous receipt, no unattended catch-up; require actual provider evidence.

## Task 5 — verification and review

- [x] Run focused tests, typecheck and build; inspect actual task diff, preserve unrelated edits.
- [ ] Isolated Electron rendering plus real installed MCP read-only session probe. Do not use this chat's separate browser tool as app evidence.
- [x] Run automatic ultra-review for transport/auth/privacy/integrity risks; fix defensible findings and repeat appropriate checks. Host-limited source-excerpt review, not independent filesystem/runtime inspection.
- [x] Record real worker/activation limits accurately; update verification and summary. No source publication.

## Follow-up: optional Gemini editor prompt (December 6)

Owner clarified that VS Code is used for development and the installed Logica app should operate independently. The installed Gemini CLI 0.72.0 shows the IDE nudge when it detects an editor and `ide.hasSeenNudge` is false. Office-generated per-worker system settings now set `ide.enabled: false` and `ide.hasSeenNudge: true`; personal Gemini settings and Chrome permissions are untouched.

Verification: the isolated Gemini settings regression failed before the change and passed after it; six related worker-MCP and Gemini authentication tests passed. `npm run typecheck` and focused `git diff --check` passed. The active Lichty session was not restarted; source applies when the updated main process next creates a worker. Standalone installer packaging and removing reliance on the VS Code-bundled Codex fallback remain separate unfinished work.

## Owner correction: separate social MCP servers (December 6)

Continue this approved implementation with four actual MCP registrations: Facebook, Instagram, TikTok and YouTube. Each gets its own grant, platform-bound worker facade, account observation and visible Settings card. Share only the existing Chrome transport/profile; preserve previously authorized access during migration, with an explicit per-platform off taking precedence. Serialize all browser activity and select the relevant platform tab before a worker action. Reject navigation to another platform and unsupported tab mutations. The old unrestricted worker facade is retired.

Account verification must recognize authenticated creator dashboards and Facebook Manage Page controls, not infer authentication from public profiles or page titles. Inspect the currently managed Facebook Page before navigating to /me, retain earlier platform checks when another check runs, and show unknown/login/failure distinctly. Full display names must not receive an invented @ prefix. Verify with realistic snapshots, independent-grant and real stdio/broker tests, typecheck/build and an autonomous review of the actual follow-up diff. No real publishing, account switch, source publication or deliberate office restart.

Source follow-up implemented and checked: 22 focused tests, typecheck, production build and whitespace checks passed. Pinned app dependency and unpack rules replace the installed-app developer-folder dependency. A Windows package directory was generated; its MCP initialized successfully under the packaged Electron executable with the configured extension/profile/output flags (25 tools discovered), without invoking a browser probe. UI observation shows four cards and an honest restart-required notice. Three constrained source-excerpt reviews completed with zero retained actionable findings; no independent full-diff/runtime review is claimed. Owner was asked to authorize the final Logica restart and fresh Lichty session. Actual full Connect and real Gemini `logicatechnology` evidence remain unpassed and must not be replaced by initialization or fake-browser tests.

## Activated Gemini and UI follow-ups

Owner explicitly approved Logica restarts and a fresh Lichty session. Actual Gemini calls verified all four intended social accounts. Automatic Chrome reconnect is active with Windows-encrypted saved connection key. CLI system-layer rejection was resolved using isolated employee user settings without weakening ACL/security checks. Auth selector and explicit worker trust decisions persist. Current UI adds four header status icons, stale-observation labels, and removes redundant idle-pause/resume controls. Final source validation: 63 focused tests, node/web typechecks, production build, and independent security-sensitive remediation review passed. Native first-message delivery exposed a startup race; task retention, authoritative pending state and failed-start recovery were corrected. Final cold-message RW3 acceptance passed through actual Gemini tools for all four accounts without Resume AI. Native header icons and automatic wake are verified. No publication or source release.
