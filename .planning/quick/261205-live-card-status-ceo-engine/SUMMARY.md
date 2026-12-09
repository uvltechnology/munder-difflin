---
status: complete
---

# Live activity labels and CEO AI settings

Cards and selected worker/CEO headers now derive cosmetic activity from actual scene transitions: walking, pantry, PlayStation, billiards, waiting for partner, paired chess/checkers, and sleeping only after bed arrival. Transient per-agent subscriptions are isolated from real engine/task/report state and protected from obsolete scenes. Busy, waking and ended engines take precedence. Paused engines are explicitly marked AI paused.

CEO now has an always-visible AI settings button and a focused engine/model view using the existing Apply/restart controls. Opening settings changes nothing. A direct Gemini API key shortcut opens Integrations -> AI providers -> Google Gemini. Earlier Keys and secrets instructions were corrected.

The terminal resource-pause overlay now says AI paused / Resume AI, retains the same-session resume handler and distinguishes resource pause from the avatar's room activity. English and Simplified Chinese new pause keys match.

Verification: 26 focused tests passed (red-green evidence retained). Node/web typechecks and final build passed. Full suite: 993 tests, 882 passed, 100 failed, 11 skipped; exactly the same 100 baseline failure titles, no new failures. git diff --check passed. Native office observation confirms worker header and card both show Walking with the correct destination after restoring the existing D: office. Owner screenshots also confirm the new CEO AI settings and direct key shortcut are present; native key/resume/Apply operations were not exercised by the agent.

Autonomous ultra-review: three independent reviewers, external cross-check and finalization; zero Certain findings. Artifacts: .workspace/logica/virtual-office/ultra-review/20261205-status-ceo/TASKS.md.

No source commit, push or deployment. No engine/model migration, API key handling, worker task or employee report change.

Follow-up: owner saved Gemini key but Usage limits does not list Gemini. The current limits menu supports five other engines; this is a separate UI visibility follow-up, not evidence that the key was refused.
