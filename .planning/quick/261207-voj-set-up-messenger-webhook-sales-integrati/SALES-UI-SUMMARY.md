---
status: implemented-and-activated
date: 2026-12-08
---

# Sales conversation UI and Sumeragi recovery

Applied the approved cards/list/chat UI with server-owned durable per-message
Read state. Explicit seen sets prevent concurrent/late/undisplayed messages being
cleared. Visible focus mode owns acknowledgements; covered chat is unmounted.
Role-scoped fixed-origin desktop access is read-only, encrypted locally, hashed
server-side, expiring and revocable. Owner edits/sends/approvals open the exact
protected web conversation. Existing generation/receipt/takeover gates remain.

49/49 service tests pass on Windows and VPS Node22. Final focused native suites:
21/21 Sales/card/recovery and 7/7 health/addendum checks pass. Node/web typechecks
and final production build pass. Three focused reviewers, cross-review and final
fix/addendum verification retained zero product findings. The older terminal
preservation fixture lacks onPtyCliMissing and cannot reach its assertions; it
is not claimed passing. Actual-component synthetic browser QA covered normal,
narrow/wide, read/unread, next action/countdown/offline and reply-edit preservation.

Reviewed service deployed; private SQLite online backup plus private config/token
backup retained on VPS. The initial SIGHUP restart was a mistake: systemd treated
it as clean exit and did not restart. Sales health was immediately restored under
its service owner, then after owner Webuzo sign-in the original enabled systemd
unit was restored (PID2014136). Temporary process removed, Sales/Stream both200,
authenticated state/devices200 and anonymous state401. Mode remains draft,
0 conversations and no signed tester event. Source hashes match reviewed files.
Future deploy helper requires administrator and systemctl restart before mutation.

Native app restarted through its quit confirmation in the same
AppData/Local/LogicaVirtualOfficeDev profile, preserving D:/Logica Virtual Office,
roster, tasks, reports, and saved sessions. Runner52372/main49244. Sumeragi's saved
session resumed (actual Claude child9796). A reply-only recovery check through the
normal message composer was delivered and produced 'Sumeragi online' plus specific
saved context. No files/assignments/client messages/posts were changed by that
check. Crash panel and green health indicator observed; stale prior exit no longer
overrides a live replacement. Green does not claim a successful model response
merely from a process being live.

2026-12-08 11:38 Manila: owner explicitly approved the device access. Actual
protected web code creation and native Settings → Sales redemption completed.
Desktop connected; Lockon, Feldt and Mileina each opened with Connected/current
Last checked. Server verifies one 30-day Logica desktop device scoped to all
three Sales roles. Original office layout restored with Lockon inbox open.
Sales/Stream health200, anonymous state401; no credential values in evidence.

Pending: actual signed Messenger tester receiving/reply/takeover proof.
Contextual Gemini replies and Marketing API publisher remain separate pending
implementation. No source commit, push, release installer or customer/social send.

Evidence: .workspace/sales-ui-20261208/review/SUMMARY.md and verification reports,
final-build.log, activation-pid.json, local QA screenshots and qa-notes.md.
