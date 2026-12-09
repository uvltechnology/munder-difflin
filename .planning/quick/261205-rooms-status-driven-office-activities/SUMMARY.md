# Random idle activities, beds and board games

Implemented locally in the existing dirty checkout, preserving the approved layout and unrelated edits. No source commit, push or deployment was requested or performed.

## Delivered

- All passive characters, including resource-sleeping engines, independently choose pantry, PlayStation, billiards, bed or board-game visits. Timers begin on arrival; reservations prevent overlap and prior activity kinds are avoided when alternatives exist. Real work/waking/removal cancels cosmetic activity without changing actual task reports or engine flags.
- Exactly two actual beds admit sleepers, one each. Sleeping bodies rotate horizontally onto their mattress, while names, thoughts and effects remain upright. Navigation tiles remain separate from visual offsets.
- A central board-game table uses paired chess/checkers visits. Play starts only after two reserved players arrive, shares a game timer and ends for both on interruption. The table footprint blocks walking; chair approaches stay reachable. Games are cosmetic idle behavior, not a complete chess rules engine.
- Existing role-based work desks remain intact. Renderer descriptions are adapted before seat lookup, and thought collision geometry follows the visible bed/sofa anchor.

## Recorded final-code verification

- Focused tests: 47 passed (14 activities and 33 workflow checks), 0 failed. Red/green evidence includes randomness/beds, pairing and both initial review corrections.
- Node/web typechecks and final build completed successfully. See typecheck.log and build.log.
- Full suite: 969 tests, 858 passed, 100 failed, 11 skipped. All 100 failure titles match the saved baseline; no new failure titles. See suite-comparison.json.
- Native app: two horizontal mattress occupants observed, independent activities across all 13 staff, paired checkers/chess and a real Graham task returning to its Production work desk before resuming idle activity. Existing D: office and all staff persisted after restart. See live-roster.json for bounded observations and report path.
- Final three-reviewer ultra-review completed with zero remaining Certain findings after adversarial cross-review. See .workspace/logica/virtual-office/ultra-review/20261205-boardgames/.

## Later user steering

Claude was verified as the same VS Code native Claude Code 2.1.336 binary with an authenticated Pro account. Empty Claude usage after app restart is an in-memory meter awaiting a new agent reply; account/authentication settings were not changed.

User requested an enlarged view of the actual CEO floor character before any manual appearance change. Exported the current custom:logica-setsuna front/back pixels using sceneFrameBufs to ../../outputs/setsuna-floor-preview-20261205/setsuna-floor-preview.png. No avatar artwork or recipe was changed. Current side-facing animation reuses the front, mirrored for left; separate isometric side art does not exist yet.
