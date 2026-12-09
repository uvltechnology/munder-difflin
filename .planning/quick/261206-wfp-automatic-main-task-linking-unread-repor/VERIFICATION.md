# Verification

## Source and automated checks

- Red/green regression: a newly delegated assignment had no bag; now app writers and agent-file normalization persist an automatic main container. Explicit parents and shared work markers retain membership; unrelated work stays separate. Existing saved legacy tasks are excluded.
- Red/green regressions cover interrupted transaction recovery before normalization, whole-group hygiene, truthful verified/blocked/review states and actionable question-card counts.
- Seen keys persist by office, task/report/review revision or source-document revision. Actual envelope opening and loaded linked documents acknowledge reads; a new report/review becomes unread.
- Actual UI hook-handler regressions cover Active leaving question mode and linked report acknowledgement.
- Completed PDF tests reject stale/missing/changed sources and unfinished work, escape raw content, and retain non-md artifact references plus separate handover fields.
- `node --test test/task-flow-regression.test.cjs test/task-bags.test.cjs test/task-bag-hive.test.cjs test/task-pdf.test.cjs test/office-report-flow.test.cjs test/office-workflow-routing.test.cjs test/office-reports-ui.test.cjs`: **54 passed, 0 failed**. Log `.workspace/task-flow-20261206/final-tests.log`.
- `npm run typecheck`: node/web exit0. Log `typecheck-final.log` in the same evidence directory.
- `npm run build`: exit0, assets copied. Log `build-final.log`.
- Focused `git diff --check`: exit0. A routine LF/CRLF warning is not a whitespace error.
- Three independent completion review scopes, three rounds: six Certain findings fixed, zero retained. Artifacts `.workspace/logica/virtual-office/ultra-review/20261206-task-flow/`.

## Actual D: office and native acceptance

Original live tasks backed up before activation at `.workspace/task-flow-20261206/live-backup/tasks.json`; SHA256 `f9849a1112c5af2616edbb5b6ced41236166f4b88e8794e313138f5802236281`.

Authorized app restart activated the changes against the existing D:/Logica Virtual Office, without re-running employee work. Actual main task **LVO-26** contains original assignment/report **LVO-25**. Native UI: **Active1**, no Unlinked row for this work, **Done · verified**, **Sumeragi**, **1/1** employee outputs accepted. Download whole task PDF, Archive whole task, Save all to memory and named permanent Delete actions are visible. Goal is concise and full instructions are in a disclosure; summary, employee assignment and report envelope are present.

Opened the actual employee envelope, saw its verified report and Download report PDF. Returned to Chat: unread banner gone. Restarted final main build; Active1 and whole-task PDF export persist. After restart the read notification remained absent. Native Needs your answer0 opens Questions & decisions inside Tasks & reports; Active returns to overview/actions. No real pending owner question was created, answered or dismissed during acceptance. Historical questions referenced by the old report were not resurrected from saved memory. Empty answer rejection/routing remains covered by the focused tests and preexisting main controls.

Final actual native PDF saved through the real Save dialog:
`C:/Users/John Ronald/Downloads/Logica-E-Invitation-Sunday-ideas-LVO-26-final.pdf`

5 pages,97544bytes, SHA256 `17a8fbae28a6cb84051988b51476b6961d3f8f0af7c3a39d1eb1b6862afa772e`. PyMuPDF reopened it and verified all5ideas, deliverable references and full report text. Initial first/last pages and final report/verifier page were rendered and visually inspected; no clipping observed. Evidence `pdf-acceptance.json`, `pdf-final-page-2.png` and prior page renders in the evidence directory.

All task IDs present in the original backup remain present; LVO-25 keeps its done status and protected verifier evidence. Only its main-task link/container was added. Independent saved memory/knowledge and source artifacts were not deleted. No Archive/Delete/Save-to-memory action was executed merely to test it. No social upload/post/schedule/message, commit, push, installer or deployment occurred.

Main PID42668, dev runner40288 at final activation, profile `LogicaVirtualOfficeDev`; these runtime IDs may drift.
