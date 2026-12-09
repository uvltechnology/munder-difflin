# CEO, manager and employee workflow

Completed locally on 2026-12-05 in branch `logica/virtual-office`. No source commit, push, publishing or deployment performed. Existing dirty branding/layout changes were retained; the saved baseline identifies this task's actual diff.

## Delivered

- One shared catalog of 13 job descriptions, required outputs and reporting responsibilities. Used by hiring templates, persistent engine instructions and Workflow role details.
- Owner -> Setsuna -> Sumeragi -> accountable employee. Progress comes only from the assigned employee's actual routed outbox message. Submitted work stays for review until Sumeragi accepts the exact latest report. Manually changing a task card or writing untrusted task evidence cannot produce accepted employee progress.
- Durable profile evidence, assignment-scoped history and protected event recovery. Same-task transitions are serialized during storage faults; original message IDs survive retry/restart and consumed inboxes. CRLF reports and outputless requests for correction work.
- One follow-up per stale assignment/report after 15 minutes through the employee/manager chain. The owner is not asked to supply employee progress.
- CEO Chat uses the real conversation reader. CEO -> Workflow shows the non-avatar hierarchy, staffing, job descriptions, reports, blockers, outputs, timestamps and reviews. Sleeping/exited engines are labeled honestly.

## Live local execution

Added actual workers to the existing `D:\Logica Virtual Office` office:

| Worker | Actual ID | Job |
| --- | --- | --- |
| Sumeragi | sumeragi-mxa72yag | Office Manager |
| Ian | ian-mxa7o9tq | Developer |

Used real Claude sessions, ordinary owner messages and each worker's own mailbox. No fixture or operator-authored employee reports were used.

| Step | Actual evidence |
| --- | --- |
| Setsuna delegates to Sumeragi | 2026-12-05T09-36-14-365Z-8adc92 |
| Sumeragi creates LVO-1 and assigns Ian | 2026-12-05T09-37-36-107Z-97f7c0 |
| Ian authors file and submits own report | 2026-12-05T09-37-55-760Z-2d782b |
| Sumeragi inspects output, accepts that report | 2026-12-05T09-38-10-909Z-f1a8e3 |
| Setsuna summarizes task and source IDs | CEO Chat reply, 17:39:43 Asia/Manila |

Output: `D:/Logica Virtual Office/workflow-checks/ceo-chain-check.md`. Independently checked the 13 names, role count, reporting/assignment chains, source employee, exact manager report reference, four actual routed deliveries and empty recovery journal. `verification/capture-live-evidence.cjs` reads the real files and writes `verification/live-evidence.json`.

The live run needed two operator interventions: a malformed CEO message was retried using a JSON serializer, and an obsolete background log wait was interrupted to allow the queued review. Permanent instructions now require serialized/validated temporary drafts, generated message IDs for delivery checks, and ending the turn after dispatch instead of unbounded log monitors. This is a checked local execution, not proof of unattended business operations.

Restarted the app with the final source and the same existing D: config. Confirmed the office map renders, both workers remain registered and sleep until needed, CEO history persists, Ian's role description is visible, and LVO-1 still shows **Accepted output** with the original employee/report/review IDs. The obsolete monitor stopped with session teardown. The dev app remains running with Workflow and the accepted task visible.

## Verification

| Check | Result | Evidence |
| --- | --- | --- |
| Pure and real HiveManager workflow tests | 33 passed, 0 failed | verification/workflow-tests.log |
| Node and web TypeScript | Passed, exit 0 | verification/typecheck-final.log |
| Final production build and asset copy | Passed, exit 0 | verification/final-build.log |
| Existing full test suite compared with saved pre-task source | Same 100 failures; no new failure titles | verification/final-comparison.json, baseline-suite.log, final-suite.log |
| Scoped existing-file diff whitespace | Passed | git diff --check |
| Native app | Role selection, job description, awaiting -> for review -> accepted evidence; persistence and working map after restart | Native inspection and live-evidence.json |

Full-suite totals: baseline 924 tests / 813 passed / 100 failed / 11 skipped; implemented snapshot 955 tests / 844 passed / 100 failed / 11 skipped. Baseline Windows/symlink/source-assumption failures remain. Final subsequent source changes only clarified JSON-delivery/waiting instructions; focused tests, typecheck and build were rerun for the relevant changes.

Three-reviewer autonomous ultra-review used the task's actual diff against the saved dirty baseline. All five Certain Medium findings were fixed; the independent evidence reviewer verified the additional B1/B2/B3 fault/reordering regressions. No remaining High/Critical blocker. Audit: `.workspace/logica/virtual-office/ultra-review/20261205-1700/`, including FIX-VALIDATION-evidence.md and TASKS.md.

## Limits

Only Sumeragi and Ian were hired for this check. All 13 roles have job descriptions/templates, but the remaining roles need real workers when relevant work exists. Customer inquiries, approved pricing, booking/payment sources, marketing accounts and real production/QA workflows still need their actual inputs/connections and separate business-task validation. Workflow is a live process/evidence view, not a drag-and-drop automation editor. The existing Advanced tools graph remains the built-in message/memory graph.
