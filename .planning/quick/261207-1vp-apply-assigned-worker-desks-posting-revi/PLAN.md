# Office task and posting UI

User approved the four concrete UI/flow improvements. Primary workflow: GSD quick; independent renderer domains use the parallel-agent skill. No commit/push/deploy or real social publication authorized.

1. Assignment-driven staff highlight and desk retention, independent of AI engine idle/sleep. Active/waiting/review assignments reserve the worker's work area; begin one-hour quiet period once no task remains, then allow cosmetic activities. Ignore archived/saved historical work. Deterministic clock tests.
2. One task-linked social posting panel: explicit platform checkboxes/All, detected account names, media order/preview, exact caption, timing, exact owner revision approval and a visible handoff to Lichty through the existing flow. Content edits invalidate approval. No OAuth revival and no automatic publication during verification. Unsupported platform/media combinations remain blocked targets.
3. Main task prominently shows its next action and responsible person; owner questions and report review take precedence over readiness. Posting state belongs to that task, not an orphan job.
4. Separate shared Chrome transport, account state and last successful verification; stale evidence is neither logout nor current posting authorization. Cached status polling does not perform browser/AI actions.

Validate with meaningful focused tests, both typechecks/build, independent review of approval/data boundaries and native UI checks. Preserve existing D: office, grants, Gemini selection, task/report/memory semantics and unrelated dirty edits. Incremental baseline: .workspace/office-ui-20261207/before.


Owner follow-up: Gemini stopped with three collapsed Pasted Text blocks. Diagnose installed CLI and actual session read-only, fix own-paste submission detection without bypassing foreign-input/menu/approval guards, test retry/start proof, then verify real session delivery after activation. Preserve pending D: work.

Review remediation: canonical destination identity binding and app-owned one-shot delivery journal added after independent three-round findings; two task responsibility/status projection issues also corrected.
