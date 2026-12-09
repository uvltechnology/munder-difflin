# Live card activities and visible CEO AI settings

Scope: latest owner requests. Inline GSD quick in existing checkout; preserve prior changes, no commit/push/deploy or engine migration.

1. Publish room transitions to an ephemeral per-agent view store. Cards show actual walking/arrival/game activity; real busy, waking and exited states take priority. Keep engine pause distinct, never mutate employee/task status.
2. Add always-visible CEO AI settings entry. Reuse existing engine/model/restart controls in a focused view; opening it must not change config or restart agents. Direct Gemini key link opens Integrations -> AI providers -> Google Gemini.
3. Latest steering: selected worker/CEO headers share the floor activity. Resource-pause terminal overlay says AI paused / Resume AI, separate from sleeping in bed; retain existing resume behavior.
4. Regression tests for transitions, interrupted/stale arrivals, scene cleanup, real-status precedence, pause overlay and CEO settings entry. Typecheck/build, compare suite with prior 100 baseline failures; inspect native UI where available.

Baseline copies: outputs/live-card-status-ceo-engine-baseline outside checkout. Prior suite: 985 total, 874 passed, 100 failed, 11 skipped.
