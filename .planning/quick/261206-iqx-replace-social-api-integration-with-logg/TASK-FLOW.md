# Unified task flow — implementation extension

Owner explicitly requested continuing MCP implementation together with the UI/task-flow requirements. One primary GSD quick, inline; no repeated approval pause. The owner clarified: deleting a task removes that task and its owned report contents; saved memory has a separate delete action and must remain.

Design: one Tasks & reports entry in the CEO navigation and one CEO AI settings tab. Each explicit main task contains its delegated assignments and report envelopes; its overview shows only summary/progress/decision state. No title-based migration: legacy tasks have no parent links, so provide explicit owner grouping and preserve all existing records. New delegated assignments carry parentTaskId. Archive/restore acts on the whole group; Save to memory prepares one complete source snapshot for all report envelopes and uses the existing verified memory receipt flow. Saved is never shown merely for queuing.

Question flow: show asker, answer recipient, root task and responsible verifier. Required answer or explicit selected option before Submit answer & Continue. Validate in main too. Persist the answer before delivery; report failed delivery honestly and support delivery retry without re-answering or duplicating writes. Multiple open questions keep dependent work blocked. Merely dismissing/closing a question does not approve continuation. A delivered answer resumes verification by the named responsible agent; it is not immediate proof that verification is finished.

Data changes: shared taskBag model resolves explicit parent links/aliases, detects cycles, retains ungrouped work and uses revisions. Main computes preview/mutation against current active/archive ledgers and protected report evidence. Delete has a named, counted confirmation; reject stale revision or external dependencies. Preserve saved knowledge, shared source files, chat/audit history and source repo. Durable multi-file transaction replays only when each file still matches its before/after hash; refuse conflicting recovery. Task tombstones prevent old callbacks recreating deleted tasks. Never execute archive/save/delete on real owner data for testing.

- [ ] Task bag model, revision and grouping tests; no inferred title groups.
- [ ] Durable group archive/delete and stale/conflict/recovery tests; preserve unknown fields and memory.
- [ ] Whole-group memory source preparation with actual receipt confirmation.
- [ ] Required answer + correct agent routing/retry + verifier UI; empty-answer backend regression.
- [ ] Unified task UI, grouped envelopes, summary and whole-group controls; remove duplicate CEO AI settings button and repeated task navigation.
- [ ] Isolated native UI checks; focused tests, typecheck/build and ultra-review.
