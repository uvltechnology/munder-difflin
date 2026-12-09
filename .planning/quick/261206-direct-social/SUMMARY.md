---
status: source-verified-external-setup-pending
date: 2026-12-06
branch: logica/virtual-office
commit: uncommitted
---

# Direct social connections and owner-approved publishing

Applied the seven-task source plan in the existing dirty checkout. Preserved existing office/profile data and unrelated edits. No commit, push, deployment, existing-app restart, provider login or live upload/publication was performed.

Implemented connection cards and staged client configuration, main-only sealed provider/account/client credentials, Google desktop PKCE/loopback authorization, read-only identity/scope checks and refresh, explicit Meta callback/TikTok eligibility blockers, trusted owner IPC, exact revision/source-byte approvals, atomic HMAC-protected jobs, restricted registered-Lichty broker dispatch, per-provider resumable sessions and receipts, existing Triggers one-shots, offline/sleep holds, cancellation, read-only reconciliation, owner-confirmed existing-attempt continuation and readable Reports review/feedback.

Entry points:

- Settings → Integrations → Apps and services → Social accounts.
- Reports & outputs → Social post review & schedules.
- [Setup and prepared-post format](../../../docs/direct-social-connections.md).

Verification:

- 62 new social behavior checks pass. The final focused combined run includes existing workflow/report regressions (119 checks).
- Full suite:1104 total,993 pass,100 failures,11 skipped. Exact failure-name comparison matches all100 baseline failures, with zero additions. Names and logs: .workspace/direct-social/regression-comparison.json and full-tests.log.
- Node/web typechecks and production build pass. Final logs under .workspace/direct-social/.
- Isolated native Electron harness: four initial Not connected cards; missing setup blocked; failed test removes readiness; old preload safe; approved→scheduled, interrupted→overdue, owner continuation→recovering, cancel→cancelled. Screenshots and native-result.json retain evidence. Test transport only; no existing-app restart or real provider access.
- Three independent reviewers used supplied source excerpts because reviewer tools were unavailable. Cross-review rejected one false positive; seven retained findings were fixed with regression evidence. See .workspace/direct-social/ultra-review/TASKS.md. Parent performed executable verification; independent filesystem execution was unavailable.

External gates remain:

- Start/activate the updated app only with separate restart authorization.
- Actual provider app configuration and owner login/identity tests. Meta needs a supported registered HTTPS callback receiver; none was deployed. TikTok public posting stays blocked by its current eligible-client rules. Google requires the owner's desktop OAuth client and enabled API.
- A legitimate production post package with natural-voice/QA evidence and exact separate owner approval before any live upload. No synthetic test package is presented as production approval.

Source implementation and deterministic checks establish no live account connection, public publication, or SEO outcome.
