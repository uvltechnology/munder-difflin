# CEO and employee functionality

Approved design: `docs/logica-office-workflow.md`, plus the owner's approval to apply all role functionality. Existing task routing and engine sessions remain the execution mechanism.

1. Centralize the 13 job descriptions and inject the role/reporting contract into persistent agent identity and generated hive instructions. Reuse the role catalog in hiring and role details.
2. Persist structured worker reports and manager acceptance on the matching task, authenticated by the actual routed sender. Owner messages, CEO/manager summaries, idle engines, and raw task labels do not constitute worker progress. Preserve task fields and ignore duplicate/outdated/mismatched reports.
3. Follow up on stale Logica workflow tasks through real mailboxes, once per unchanged report/assignment. Leave legacy tasks alone.
4. Add a live Workflow view with role details and source-backed task states; replace the CEO's empty Chat body with the existing session conversation reader.
5. Verify pure behavior and the real HiveManager routing/persistence boundary, run typechecks and the existing test suite, inspect the live app, and run autonomous ultra-review on only the task's diff against its saved baseline. Fix confirmed findings and record verification limits.

No live customer messages, external publishing, deployments, or source commits are part of this implementation. A controlled local scenario demonstrates the mechanism; a live AI scenario must be labeled separately.
