---
status: complete
---

# Make the CEO's pending question and message queue understandable

Scope: a native CLI question is waiting, but Chat hides it behind Advanced tools and the queue says only busy. Preserve the original queued owner instruction and all posting approvals.

1. Reproduce question status/idle drift and queue messaging with focused tests.
2. Show an explicit question card and direct answer view in CEO Chat. Distinguish new instructions from answers, and name the recipient. Use existing native question validation; never submit an answer or an approval automatically.
3. Keep an open question authoritative over silence/idle and reconcile its presence after a renderer refresh from the main process.
4. Run focused regression tests, typechecks and build, review the actual task diff, then verify the real UI. Do not publish, create another task, commit, push or deploy.
