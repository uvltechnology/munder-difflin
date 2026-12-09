# Report read status and employee identity

Implemented inline in the existing dirty checkout, preserving other work. No commit, push, deployment, app restart or staff/client message.

## Changes

- Assignments and employee report envelopes explicitly show Unread, Read or No report yet. Main-task cards and report tabs show unread counts.
- An assignment opens its specific report. Only actually opening that envelope acknowledges it; viewing the overview does not. Persisted office/revision-scoped keys remain unchanged, and new employee/reviewer revisions become unread.
- Owner steering: bottom employee cards and focus sidebar show the canonical department and position instead of passive Walking/Playing/Pool labels. Real assignments, input holds, startup and process problems remain separate. Unknown hires retain their supplied role with a neutral Team department. Floor activities and workspace headers keep their existing behavior.
- Identity uses shared officeRoles metadata, including identity after a rename. Cards have enough height for identity, engine health, work evidence and CEO voice controls. Management appears next to the CEO title so the name remains visible.

## Evidence

- Red before implementation: three report behavior regressions and seven employee identity/rendering regressions failed for the expected missing behavior.
- Final focused tests: 68/68 passed across report flow/UI, task bags/actions/posting UI, employee identity/card/sidebar rendering, AI health and worker presence.
- Node/web typecheck passed; production build passed. Scoped whitespace/diff checks passed.
- Native Main Office window 130222206: focus sidebar shows department and position; normal Office view shows the same identities in bottom cards. CEO full name is visible. Actual archived LVO-26 shows All reports read and individual Read badges while Done/accepted remains separate.
- No unread employee report was opened merely to test acknowledgement; that behavior was exercised with isolated fixtures. No live report history, task contents, grants, provider or customer messages were changed.

## Read-only Sales/Messenger question

The existing Facebook MCP exposes visible browser actions to explicitly granted workers and scopes navigation to facebook.com and its subdomains. A Page inbox sales-reply flow is feasible. Current social discovery/instructions route checks/publishing through Lichty; no dedicated Sales inbox watcher, existing-AI coordination or automatic fallback-reply flow was found. Lockon fits inquiries, Feldt quotes/follow-ups, and Mileina bookings. This question did not authorize adding client auto-replies or sending messages.

Logs and before-edit snapshots: .workspace/report-read-status-20261207/.
