# New task / Clear chat

Implemented a visible action above CEO Chat. It starts a fresh provider conversation through the existing idle-only queue and cleans the readable Chat view at an office/agent-scoped transcript boundary. Tasks, reports, source transcripts and saved knowledge remain available.

The action explains availability while working, answering a question, carrying queued messages or terminal input, or using an engine without a verified reset command. Delivery remains pending until its receipt confirms the command. A withdrawn, failed or restored reset without a queue owner offers explicit Use current conversation recovery and preserves the user's draft. Shared preparation and confirmation gates cover docked/focus Chat and ordinary Terminal composers, including stale send handlers.

## Verification

- Final focused run: 54 passed, zero failed. Covers the real component action, failure/race paths, provider eligibility, transcript filtering, scoped persistence, actual queue withdrawal and Terminal composer recovery.
- Node typecheck passed earlier; final web typecheck and production build passed after all production changes. A Windows case-only module-name collision was corrected by renaming the pure module to newTaskChatModel.ts.
- Expanded provider/terminal automation checks exposed three unrelated assertions in untouched modules: focus rides along, abandoned draft becomes stale, and user owns prompt. These are documented in .workspace/new-task-chat-20261207/verification.log; this task does not claim the full suite passes.
- Three-scope ultra-review, peer challenges and independent fix addenda completed with zero retained findings. Four Medium findings were fixed and regression-tested.
- Native Main Office on 2026-12-07 around 22:14 Asia/Manila visibly shows New task / Clear chat, New task ready and the clean conversation. The agent only activated/read the existing window; it did not press Clear or submit any live instruction. The existing reset-ready state is observation, not a newly executed end-to-end reset test.

## Scope

Primary files: NewTaskChat.tsx, newTaskChatModel.ts, chatResetState.ts, useChatReset.ts, CommandCenterPanel.tsx, HistoryView.tsx, MessageQueueComposer.tsx; focused new-task tests and updated CEO-question SSR fixtures. Task-local before-edit snapshots and logs are in .workspace/new-task-chat-20261207. Existing unrelated edits were preserved. No commit, push, deployment, app/agent restart, task deletion or client/social transmission.
