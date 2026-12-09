# Logged-in browser MCP for Lichty

December 7 transport update: the owner approved replacing extension attachment to personal Chrome with one Logica-owned persistent profile. See `2026-12-07-managed-social-browser.md` for the current transport. The historical extension verification below does not establish sign-in in the new profile. Per-platform grants, account checks, exact posting approvals and receipt requirements remain.

Status: implemented and live-verified through Lichty's actual Gemini Flash session on December 6, 2026. Facebook Logica, Instagram logica_technology, TikTok logicatechnology and YouTube Logica Technology returned signed-in through four separate real MCP tools. Current-profile automatic reconnect after app restart is verified. Header icons and unobtrusive automatic-wake UI follow-ups are implemented; queue-triggered native first-message delivery passed without Resume AI. The actual RW3 Gemini transcript and four account results are recorded in `.workspace/browser-social/lichty-final-gemini-evidence.json`. No real publishing or standalone installer release.

## Owner requirements and evidence

The owner chose to remove social API/OAuth integration, put a browser MCP connection in the app, let Lichty use the existing logged-in Chrome session, and show a Connected indicator. Preserve review and owner approval before posting.

Native Chrome TikTok Studio was inspected read-only on December 6, 2026 and showed the actual `logicatechnology` account and its existing posts. This proves this chat's computer-use access only, not Lichty's MCP access or app readiness.

The app has an MCP catalog, per-worker grants and a capability-authenticated loopback broker. Its ordinary Playwright catalog entry launches a separate browser. The replacement explicitly registers each social MCP server in Gemini's isolated per-agent user settings alongside its existing lifecycle hooks, leaving global Gemini authentication/configuration intact. Loading and exercising those registrations in Lichty's actual Gemini session is a separate acceptance gate.

## Selected design

Electron main owns one persistent Microsoft Playwright MCP connection in extension mode to the owner's existing Chrome profile. Login cookies remain inside Chrome. Do not export cookies, copy passwords, change Chrome security or silently switch to an empty browser profile. Use the installed compatible Playwright MCP package; show any missing prerequisite explicitly.

The app's MCP screen has four separate servers/cards: `social-facebook`, `social-instagram`, `social-tiktok`, and `social-youtube`. Each has independent employee permission, Connect/account-check/Disconnect controls and account evidence. Share only the Chrome transport/profile, with its settings in a separate collapsed connection panel. Checking or disconnecting one provider must retain the others. Existing broad Chrome consent may migrate to narrower platform grants; an explicit platform OFF always wins. An owner-started connection must call a real read-only browser tool before claiming Connected. Show Waiting for Chrome approval when extension confirmation is pending. The owner handles login, verification codes and CAPTCHAs. Retain configuration across restart, but reconnect and check the transport again.

The exact compatible Microsoft Playwright MCP package is an app dependency and is unpacked with its runtime dependencies for child Node execution. Installed builds must not depend on a developer's `~/.codex/tools/browser-tabs` folder. Platform facades use their own registration and broker authorization, route visible actions to that platform and reject cross-platform navigation. This is visible browser automation with owner interaction; it is not a browser security sandbox.

Explicitly granted workers use an MCP facade over the existing authenticated loopback broker. Derive their identity from the capability, never request fields. Lichty is the intended initial worker; do not grant all staff browser access. Pass his selected MCP servers through Gemini's isolated per-agent user settings, preserving lifecycle hooks and personal global configuration. Existing employee auth-method selection and trust refusals persist; first-time isolated OAuth sign-in is a separate, untested path. The current worker uses the app-saved Google key via process-only environment. The indicator and Lichty's actions must refer to the same live app-owned session.

## Indicator contract

- Not configured: setup has not been completed.
- Connecting / Waiting for Chrome approval: connection pending; no readiness claim.
- Connected: the live app-owned MCP session answered an actual browser probe. Show the session/profile description and Last checked time.
- Disconnected / Error: Chrome or the MCP process/transport stopped, the probe failed, or the owner disconnected. Immediately clear earlier readiness.
- Needs login: a checked destination shows login instead of its account controls.

MCP connectivity and provider login are separate. A green Browser MCP indicator does not mean all four social accounts are signed in. Display account names only after reading actual visible account controls, with separate timestamps. Unobserved destinations stay Not checked. Expired observations show Recheck needed and Last seen, remain unknown and never stay green. Header brand icons are bright with a green dot only for fresh identity plus current transport/grant; gray represents disconnected/login/not checked; amber represents stale/unknown evidence. Icons open MCP Servers and poll cached app status without invoking a model. Re-check the active account before every upload/final publication because it can change after an earlier check. A saved toggle, running process, worker message or this chat's access must not produce Connected.

## Posting safeguards

Keep Reports/Questions review of the exact video, cover, complete copy, destinations, visibility, disclosures and chosen Asia/Manila time. Changes require review again. Carry the approval context to Lichty; it grants no unrelated account changes or posts.

Use ordinary visible provider controls through the selected session. Verify the active account matches the approved destination. Stop for login, unavailable browser permissions, changed media/copy, cancelled or expired approval, or an ambiguous prior submission. Do not inspect hidden credentials or call private/internal publishing endpoints.

Keep Logica and Chrome open and the computer awake for desktop-driven schedules. Missed jobs wait for owner review. A website-native scheduled post retains its actual schedule/account evidence. Inspect existing posts before retrying an uncertain submission. Record actual provider IDs/links and visible published/scheduled/processing status; a click or worker assertion alone remains Reported / Needs verification.

## Verification

Use a deterministic fake MCP process for initialization, probe success, permission wait, timeout, malformed/oversized messages, process exit, disconnect, stale in-flight checks and reconnect. Failures must clear a green indicator. Test per-worker denial, forged identity, retired API endpoints and Gemini settings merging without changing global settings/hooks.

Check indicator rendering in isolated Electron, then verify read-only access through the app-owned MCP and Lichty's actual Gemini session against `logicatechnology`. That real worker check is required before claiming his access works. A real post still requires exact content approval. Owner later explicitly authorized the app/worker restarts used for verification. No commit, push, deployment, public callback or developer-app deletion was performed. No real post/upload is authorized by read-only verification.

## Alternatives

The default Playwright catalog entry opens a different profile. Per-worker direct extension clients would not give the app a shared live connection, so an independent health probe could misleadingly show a different client's status. The selected app-owned connection plus worker facade keeps the indicator and actual worker activity together.

## Primary documentation

- Microsoft Playwright MCP extension and logged-in sessions: https://github.com/microsoft/playwright-mcp#browser-extension
- Gemini CLI MCP settings and discovery: https://geminicli.com/docs/tools/mcp-server/

After owner review, continue through the existing GSD quick workflow inline. Do not duplicate planning through another execution workflow.
