# Saved engines, crash recovery and focus status

Status: implementation/checks complete and activated after owner-approved restart. Four Gemini assignments and seven Claude Sonnet settings persist. Actual Codex model discovery required correcting Ian/Graham to GPT-6.1 Sol. Graham no longer crashes on Claude flags. The subsequent Windows folder-ownership blocker is also resolved: native sandbox setup has errors=[], and Graham's actual in-app read-only recovery turn read all five requested startup files with no blockers in 28.5 seconds. Normal Windows account retained; no permanent app elevation or sandbox disable. No product QA performed by the recovery check. See ACTIVATION.md for current facts; the original pending steps below are retained as execution history.

## Implemented

- Wake reads the current durable employee engine/model command, overrides stale registry/saved-provider metadata for known executables, and resumes only within the same engine.
- Quoted known executable paths are classified correctly. Authored recipes retain exact quoting; structured remembered argv is preserved, with guarded optional publication that never saves a lossy recipe.
- Focus sidebar and header subscribe to the same per-agent room activity. Actual crash/waking/work takes priority; AI paused is distinct from a floor sleep/game/break.
- Native Windows Claude installation is found when PATH omits USERPROFILE/.local/bin. Existing Pro login was verified earlier in the same run; it was not removed.
- Hive Gemini starts receive only the owner's saved Google key and process-local API-key auth override. No global Gemini auth-file changes.

## Requested role settings

Approved: Wang Liu Mei, Lichty, Tieria, Aeolia -> Gemini Flash. Ian/Graham -> Codex GPT-6.2 Sol. Remaining seven -> Claude Sonnet 5.5. Sonnet defaults/staff were already saved. Four Gemini assignments and Graham provider correction are prepared but NOT APPLIED while the old app is running.

Concrete guarded script: .workspace/claude-recovery-20261206/apply-role-models.cjs. Uses actual RosterStore backup/atomic write, exact ID/name matches, asserts 13 staff and preservation of all queues/notes/other fields. Requires confirmed dead old main PID before --apply. The current old app PID is 42456 (must refresh before use). Re-launch helper: .workspace/claude-recovery-20261206/restart-dev.ps1, retaining the same dev profile and D: office.

## Verification

52 focused checks passed, including wake/quoted recipe/two-cycle persistence, activity/focus, path resolution/PTY environment and Gemini startup env. Node and web typechecks passed. Final production build exit 0. Logs: regressions-final.log, build-final.log. git diff --check passed for task-touched tracked files.

A broader focused run passed47/51. Four failures exactly match prior recorded baseline failures (Restart & Continue pooled-terminal behavior and three custom provider auto-flag cases); not introduced by this task.

Three-reviewer, three-round completion review identified two Medium/Certain issues (quoted executable inference; lossy argument round-trip). Both fixed, regressions verified red/green, and both original reviewers rechecked with zero remaining findings. Review: .workspace/logica/virtual-office/ultra-review/20261206-0834/TASKS.md.

## Pending activation

1. Owner confirms the observed quit warning.
2. Close old app, verify PID gone, apply guarded approved role changes.
3. Relaunch same profile; open current existing D: office.
4. Verify persisted role models and actual Graham Codex startup without Claude flags; verify Gemini startup/key route where needed.

No commit, push, publishing, deployment or new external content jobs.
