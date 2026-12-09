---
status: API retirement source verified; browser MCP written design awaiting owner review
date: 2026-12-06
commit: uncommitted
---

# Replace API setup with the owner's logged-in browser

Owner steering: remove the social API/OAuth integration, use the existing logged-in Chrome profile through an in-app browser MCP connection for Lichty, and show an honest connection indicator.

Primary workflow: GSD quick, inline. Preserve unrelated dirty source, D: office data, reports, media, credentials and existing accounts. No commit, push, deployment, provider app deletion, real post or automatic app restart.

1. Remove only the previous direct-social runtime, broker, preload and UI wiring using the exact task diff. Keep dormant source and durable records for recovery; preserve normal Reports owner review and video production.
2. Verify the retired publishing endpoints cannot dispatch writes, run relevant existing tests/typechecks/build, and record activation separately.
3. Prepare a concrete design for app-owned Browser MCP, shared Chrome session, Lichty access and a verified connection indicator. The new architecture requires owner review under the brainstorming skill before product implementation; this approval must not delay the explicitly requested integration removal.

Browser access observed: native Chrome TikTok Studio shows the actual logged-in `logicatechnology` account. This is evidence for this chat's computer-use access only; it does not prove Lichty's MCP access or an app-owned connected session.

Acceptance for removal: no social OAuth cards, no live main-process API publisher entry points, no social API bridge in preload, existing unrelated workflow unchanged. Browser MCP readiness remains explicitly pending until implemented and tested through Lichty's real engine.

Progress: steps 1 and 2 completed locally. 120/120 focused checks, node/web typecheck and build passed. Five wiring files match the exact pre-integration task baseline. No existing-process restart/activation. Step 3 written spec prepared at docs/superpowers/specs/2026-12-06-logged-in-browser-mcp-design.md; owner review pending. Browser MCP and indicator remain unimplemented.
