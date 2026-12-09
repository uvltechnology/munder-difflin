# New task / Clear chat

Bounded UI addition using the existing provider-aware context-clear command and idle-only queue. Inline GSD quick; no commit, push, deployment, restart or live clear merely to test.

1. Add a visible Chat toolbar action, clear availability/reason and delivery status. Disable it during work, a question, queued messages or terminal input. Reuse the existing queue and receipt tracking rather than writing directly to the CLI.
2. Keep the Chat view clean after the action using an office/agent-scoped transcript boundary, persisted locally. Follow new messages and new session files, without deleting transcript files, tasks, reports or saved memory. Capture the boundary before enqueue; do not clear on capture/enqueue failure or another agent/office taking over.
3. Regress eligibility, provider commands, precise transcript filtering, preservation of new replies and errors. Verify actual component rendering/queued action, focused existing history/queue tests, typecheck/build and native visible controls. No live conversation clear is needed to prove the button exists.
