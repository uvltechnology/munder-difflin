# Report read status visibility

GSD quick, inline. Existing user-approved task/report flow; no commits, pushes, deployment or social writes.

Root cause: revision-scoped persisted seen tracking already exists, but assignment rows and main-task cards omit it. Report envelopes show only Unread and lose the label once seen. Assignment clicks switch to the reports tab without opening the selected report.

1. Regress overview and envelope visibility, precise report opening/acknowledgement, unread counts, no-report state and new review/report revisions. Retain the existing office/revision-scoped persisted keys.
2. Add explicit Unread/Read badges to assignments and envelopes, a main-task unread count, and direct selected-envelope opening. Viewing an overview or closed report must not acknowledge it; only opening the report does.
3. Verify focused report/task tests, typecheck/build and native UI with existing records. Preserve existing read history, task/report contents, other source edits and active employee sessions. Use renderer hot reload; no app restart for this renderer-only change.

Owner steering: employee cards and focus sidebar should show department and position instead of Walking/Playing/Pool. Use canonical officeRoles metadata, preserve real assignment/error/typing states separately, and leave floor activities and workspace headers unchanged. Add focused identity/presentation coverage; verify alongside the report changes. Sales/Messenger feasibility is a read-only question, not authorization to enable client replies.
