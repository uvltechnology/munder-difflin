---
name: video-production
description: Use when an office assignment involves editing recorded clips, making a branded product video, reviewing its media or SEO, or preparing social video drafts for owner review.
---

# Logica video production

Read `VIDEO-PRODUCTION.md` in `HIVE_ROOT` for the shared tool paths, brief, role handoffs and output locations. The toolchain lives in `video-production` beside the hive. Load only the upstream skill needed for your step; the installed sources and versions are in its `toolchain.json`.

- Lichty: creative brief, captions, cover copy and Sunday content plan; after exact owner approval, schedule and publish through connected authorized accounts, with real IDs/links or a blocker.
- Marina: best-take/edit decisions with I Hate Editing, branded motion with Remotion, local media operations with ffmpeg-skill. Keep originals intact.
- Ian: maintain the local tools and reusable compositions; help with a reproducible technical failure.
- Graham: independently measure exports, inspect frames, check audio/caption timing and compare the result with the brief. Record checks actually performed.
- Tieria: review title, post caption, relevant keywords/hashtags, cover text, accessibility and factual product claims. SEO review is not a promise of reach.
- Louise coordinates production dependencies. Sumeragi reviews actual employee outputs; Setsuna presents them to the owner.

Use the documented Windows environment before running upstream scripts. Pin the spoken language; proofread local transcripts. Use supplied footage, screenshots and licensed assets. The upstream Adobe enhancement, remote image/video generation and media-upload steps are outside this local setup.

Marina must offer a short natural voice audition before the full edit. Robotic Windows test narration is not an approved production voice. Verify voice access, cost and commercial-use terms; retain the chosen voice/script revision. Read LOGICA-WORKFLOW.md for the current social MCP flow; the owner rejected Metricool. Scheduling belongs to Lichty, after owner approval and a chosen time. Saved public links are still unauthenticated.

Deliver the draft MP4, preview/contact sheet, editable sources, caption file and readable QA/SEO notes under the job folder. Report through the existing LOGICA_STATUS/LOGICA_REVIEW chain with actual file paths. A render is not QA approval. A saved account link is not an authenticated integration. Owner approval applies to the exact revision; changed content needs review again. Publish only through a connected, explicitly authorized account and retain the platform receipt.

## Shared Chrome session

All employees discover the current office social capabilities with `md-social --json`; an empty legacy API integration list does not describe social MCP. Coordinate verification and posting through Sumeragi to Lichty's actual granted worker ID, using his configured Gemini session. When the owner only says post, ask which platforms. all/lahat means Facebook, Instagram, TikTok and YouTube, including any blocked targets; FB or an explicit list means only those targets. Read LOGICA-WORKFLOW.md for destination questions, exact draft/account approval, media compatibility and per-platform publication evidence. Never silently omit an unsupported target or convert media without approval.

The owner replaced social API/OAuth setup with four separate app-owned MCP servers: `social-facebook`, `social-instagram`, `social-tiktok`, and `social-youtube`. Each needs its own employee grant and exposes `browser_session_status`, `social_account_check`, and `browser_action`. Use the server for the approved platform; it selects that platform's Chrome tab and rejects other-platform navigation. Read status and its availableTools argument schemas, then use social_account_check to identify the active account or managed Page. The servers use the SAME signed-in Chrome profile shown in MCP settings. A Connected transport is not proof of a signed-in social account. Read visible account controls immediately before uploading or submitting; stop if the approved account does not match. Never export cookies/passwords, run arbitrary page code, inspect credentials/network requests or use private publishing APIs.

Browser publishing is not automatic approval. Obtain the owner's approval of the exact video/media revision, caption, destination account/Page and posting time in Asia/Manila. Keep Logica and Chrome open and the computer awake for scheduled browser actions; never silently catch up a missed time or retry an uncertain submission. Do not claim Lichty's real Gemini access is verified until his actual session uses the selected platform MCP and visibly confirms the intended account (for this setup, TikTok `logicatechnology`).

Before a final publication, retain the exact owner approval for the media, cover, full copy, destinations, visibility/disclosures and Asia/Manila time. Changed content needs review again. Login, OTP and CAPTCHA belong to the owner. Keep Logica, Chrome and the computer awake for desktop schedules; missed work waits for review. Never auto-repeat an uncertain submission: inspect the provider's existing posts first. Only actual visible provider receipts/IDs/links and published/scheduled/processing state count as evidence; a click or your own message does not prove publication.
