# Logica Virtual Office: roles and workflow

Date: 2026-12-05

Status: implemented and checked with 47 focused workflow/activity tests, a live local CEO -> Sumeragi -> Ian scenario, and a real Graham QA task. At the owner's request, all thirteen roles are now registered in the existing D: office through the normal hire flow. The hierarchy, persistent job briefs and Workflow view use the existing hive execution mechanism. Customer/analytics connections still require their actual sources.

## Intended outcome

The owner supplies goals, priorities, business requirements, and decisions. Setsuna turns those goals into plans and delegates execution through Sumeragi. Employees do the work and report their own progress. Sumeragi follows up and consolidates those reports; Setsuna gives the owner a concise operational summary.

The owner is not the source of employee task status. When there is no employee report, the office must say that an update is missing and follow up with the employee.

## What exists in the app today

- Employee role templates already exist in `src/renderer/src/components/AddAgentModal.tsx`.
- The hive has real employee inboxes/outboxes, task records, routing, and execution hooks. These are the existing mechanisms to use for the workflow.
- The CEO's Advanced tools -> graph view is implemented by `src/renderer/src/components/MemoryGraphPanel.tsx`. It shows agent/message relationships and optional memory topics.
- A separate CEO -> Workflow tab shows the agreed reporting process, registered staff, job descriptions and actual task evidence. The memory/message graph remains available under Advanced tools.
- A character on the office map is not proof of an active employee. Work must be assigned to an actual registered worker with an available engine.

## Assignment and reporting chain

Solid arrows carry goals and assignments. Dashed arrows carry reports and results.

```mermaid
flowchart TD
    Owner["Ikaw: goals at decisions"] --> CEO["Setsuna: CEO"]
    CEO --> Manager["Sumeragi: Office Manager"]
    Manager --> Sales["Sales: Lockon, Feldt, Mileina"]
    Manager --> Marketing["Marketing: Tieria, Lichty, Wang Liu Mei, Aeolia"]
    Manager --> Production["Production: Louise, Marina, Ian, Graham"]
    Sales -. "Employee reports and outputs" .-> Manager
    Marketing -. "Employee reports and outputs" .-> Manager
    Production -. "Employee reports and outputs" .-> Manager
    Manager -. "Consolidated employee updates" .-> CEO
    CEO -. "Summary, blockers, decisions needed" .-> Owner
```

Sumeragi owns the assignment record and follows up with the named employee. Louise coordinates production dependencies without replacing the responsible employee as the source of progress. Production employees report their own work to Sumeragi and include Louise when a production handoff or dependency is involved.

## Job descriptions

| Employee | Position | Responsibilities | Expected output | Reports to |
| --- | --- | --- | --- | --- |
| Setsuna | CEO | Understand the owner's goal, set priorities and success criteria, plan work, delegate through Sumeragi, resolve escalations, and summarize employee-backed results. | Prioritized plan, decisions, and an operational summary with sources and blockers. | Owner |
| Sumeragi | Office Manager | Break the CEO's plan into tasks, identify the responsible employee, coordinate dependencies and deadlines, follow up on missing updates, review returned work, and consolidate reports. | Assignment records, follow-ups, review results, and a consolidated operations report. | Setsuna |
| Lockon | Inquiries and Consultation | Review inquiries from connected sources, collect event requirements, identify missing details, and recommend a package from the approved catalog. | Inquiry brief, missing-information list, and a draft consultation response. | Sumeragi |
| Feldt | Quotes and Follow-ups | Prepare quotations from approved pricing, track quote responses, and prepare follow-ups. Escalate discounts or deadline exceptions. | Quote draft, quote status with its source, and a follow-up queue. | Sumeragi |
| Mileina | Booking and Handoff | Check booking details, required assets, and payment/booking confirmation from the actual source. Prepare a complete production handoff. | Booking checklist, missing requirements, and a production-ready brief. | Sumeragi |
| Tieria | SEO Specialist | Review connected search/site data, research relevant keywords, and prepare SEO improvements and content recommendations. | SEO findings, source references, and proposed page/content changes. | Sumeragi |
| Lichty | Social Media Specialist | Prepare the content calendar, captions, creative briefs, and platform-specific drafts. Track the status of approved content using connected source data. | Content calendar, post drafts, creative briefs, and content status updates. | Sumeragi |
| Wang Liu Mei | Partnerships and Lead Research | Research relevant vendors, creators, and potential partners; record sources; qualify leads; and prepare proposed outreach. | Sourced lead list, qualification notes, and outreach drafts. | Sumeragi |
| Aeolia | Ads and Analytics | Prepare campaign recommendations and summarize actual spend, inquiries, bookings, and results from connected reports. Escalate budget decisions and discrepancies. | Campaign brief, source-backed performance report, and budget questions. | Sumeragi |
| Louise | Production Coordinator | Turn the booking handoff into a production plan, coordinate assets and task dependencies, track revisions and milestones, and flag delivery risks. | Production brief, dependency checklist, revision tracker, and delivery-risk report. | Sumeragi |
| Marina | Graphic Designer | Create invitation layouts, monograms, print artwork, and event graphics from the approved brief. Handle design revisions and provide usable assets. | Reviewable proofs, asset files, and a revision summary. | Sumeragi; coordinate production handoffs with Louise |
| Ian | Developer | Implement approved invitation pages and features in the correct working branch; use the provided copy/assets; and produce a preview for review. | Working preview, changed files/branch, and implementation notes. | Sumeragi; coordinate production handoffs with Louise |
| Graham | QA/QC Specialist | Compare the output with the booking brief, test event details, links, RSVP, and rendering, and report specific defects and checks performed. | QA report with evidence, defects, retest results, and a release recommendation. | Sumeragi; coordinate production handoffs with Louise |

## Example: inquiry to delivery

1. Lockon prepares the inquiry brief from a real inquiry source.
2. Sumeragi routes the complete requirements to Feldt for a quotation.
3. Feldt records the quotation and follow-up outcome from its source.
4. Mileina checks a confirmed booking and prepares the production handoff. An inquiry or quote is not a confirmed booking.
5. Louise coordinates the production brief, asset requirements, and dependencies.
6. Marina prepares artwork; Ian implements the invitation using the ready assets and approved brief. Tasks may run in parallel when their dependencies permit it.
7. Graham checks the preview and reports defects or passing checks. Defects return to the responsible employee through Sumeragi, with Louise coordinating production dependencies.
8. Sumeragi checks that the required outputs and QA results are present, then reports readiness to Setsuna.
9. Setsuna presents the result and any release/customer decisions to the owner. Readiness, deployment, and customer delivery are separate recorded events.

Marketing work follows the same assignment/reporting chain. It is not a mandatory step in every booking.

## Employee reporting contract

Each update must identify:

- Task ID and the employee responsible for it.
- Reported state and what actually changed since the previous update.
- Next action, and a specific blocker when blocked.
- Result, file, preview, source record, or other evidence when there is an output.
- Report timestamp and the original employee message/reference.

| Display state | Evidence required |
| --- | --- |
| Assigned / awaiting employee update | A task assignment exists, but there is no employee progress report yet. |
| Assignment accepted | The employee accepts the assignment; work has not yet been reported as started. |
| Working | The responsible employee reports work in progress on that task. |
| Blocked | The employee reports a blocker and the input or decision needed. |
| For review | The employee submits an output for the required review. |
| Done | The output and the required review/acceptance are recorded. An employee saying "done" alone does not prove acceptance. |
| No recent update | The last report is shown with its timestamp and a follow-up is outstanding. The previous state is retained; a missing report is not evidence of progress or failure. |

These display states map to the existing task ledger's todo/doing/blocked/done states. Source reports and reviews are saved separately in the app profile, scoped to the existing hive, so manually editing a task card cannot fabricate employee evidence.

CEO and manager summaries preserve the employee source. A summary is not a new employee report. The owner's goal, a manually moved card, an avatar animation, an idle engine, or a successful message delivery must not be presented as evidence of task progress or completion.

If the task has no connected data source, report the missing connection or data. Do not invent inquiry counts, bookings, advertising results, customer responses, or completion percentages.

Follow-ups stay attached to their task and employee. Avoid duplicate reminders for the same outstanding update. Escalate missing business requirements or decisions to Setsuna, then to the owner when needed; do not ask the owner to supply employee progress.

## Workflow view

Open CEO -> Workflow alongside Chat, Tasks and Approvals:

- Show the assignment/reporting chain and department membership as labeled nodes and arrows.
- Select an employee to inspect the job description, assigned tasks, latest employee report, source timestamp, blockers, and output references.
- Mark roles that do not yet have a registered worker or available engine.
- Drive task state from recorded assignments, employee updates, and review records.
- Keep the existing Graph view for messages and memory. The new Workflow view explains and monitors the business process; this first version is not a drag-and-drop automation builder.

## Execution and verification

Unassigned avatars independently choose random pantry, PlayStation, billiards, bed or board-game visits. Engine resource-sleep does not force every avatar to sleep: it is separate from the cosmetic idle activity. Leisure lasts 20-65 seconds after arrival; bed rests last 35-95 seconds. Each visit chooses a free reachable spot and avoids repeating the previous activity where possible. Real work or waking cancels a visit immediately and returns the worker to their job's home desk. Waiting/typing, blocked, compacting, looping and stopped states remain distinct. Activities never change employee reports or claim task completion.

Exactly two beds can be reserved, one worker each. Sleepers lie horizontally over the mattress with Zs; nobody sleeps on the floor. When beds are full the others choose another activity. Pathfinding uses walkable approach tiles; bed/sofa poses use a separate visual offset and correct furniture depth. Role desks use the durable job rather than hire order, including workers renamed or given another portrait.

The central hall has a board-game table with two facing seats and a rug. Idle workers can invite another available idle worker. Chess/checkers starts only when both arrive, shares a 35-80-second session with alternating turns, and ends for both if either gets work or leaves. A lone arrival waits for a partner rather than playing alone. The table blocks walking through it; room and department routes remain reachable. This is ambient office behavior, not an independent chess engine or an employee task report.

The shared role catalog supplies hiring templates, persistent agent instructions and Workflow role details. Both the Claude spawn prompt and other engines' identity context receive the reporting contract. CEO Chat uses the existing real session history reader.

`LOGICA-WORKFLOW.md` is generated in the hive root. It documents assignments, employee `LOGICA_STATUS` messages and manager `LOGICA_REVIEW` acceptance. Real outbox routing supplies the sender and message reference. A 15-minute stale assignment/report prompts one follow-up per unchanged state through the manager/employee chain. Legacy tasks are unchanged until explicitly assigned to the Logica workflow.

Controlled HiveManager tests exercise actual outbox delivery, persistence across restarts, rejected impersonation/manual task evidence, review acceptance, secret redaction and follow-up delivery. These validate the mechanism separately from a live AI execution or external business integration. Verification results are recorded in the quick-task summary.

Live local check on 2026-12-05: registered workers Sumeragi and Ian used their own Claude sessions and mailboxes. Sumeragi created LVO-1; Ian wrote `D:/Logica Virtual Office/workflow-checks/ceo-chain-check.md` and submitted employee report `2026-12-05T09-37-55-760Z-2d782b`. Sumeragi inspected the file and accepted that exact report in review `2026-12-05T09-38-10-909Z-f1a8e3`. Setsuna's Chat summary cited the task and source IDs. The Workflow view showed Awaiting employee update, then For manager review, then accepted completion from those actual messages.

The live check required a retry after an invalid hand-written JSON draft and interruption of an obsolete background log wait. Permanent role/workflow instructions now require serialized JSON, complete temporary drafts, actual delivery proof, and ending the turn after dispatch so incoming reports can be delivered. This check demonstrates the local delegation/report/review chain; it does not establish unattended business operations or connected customer/marketing integrations.

Preserve the approved office layout and existing office folder at `D:\Logica Virtual Office`. Source changes do not by themselves publish or deploy anything.
