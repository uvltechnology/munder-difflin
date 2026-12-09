# Marketing refresh recovery - 2026-12-09

User reported `marketing:list: TypeError: fetch failed` while the previously loaded published job remained visible. Live staff CLI status/list reads currently succeed. The precise earlier transport failure cannot be reconstructed from its generic message, but an actual-component regression confirmed the UI retained an automatic-load error after subsequent successful polls.

MarketingPanel now separates refresh errors from action errors, clears the refresh warning only after a successful current read, ignores older responses arriving after a newer refresh, preserves draft and history while temporarily offline, and displays a plain connection message. Initial loading/offline does not prompt for a new pairing token. A real missing/expired device credential still exposes reconnect controls. Automatic polling remains read-only; publication actions are unchanged.

Verification: three regressions failed before the fix; the action-error preservation control already passed. After fixes, all 12 focused Marketing client/panel/policy/status tests pass, including actual expired credentials. Web TypeScript and final renderer build passed. Diff whitespace and test syntax checks passed. The renderer was backed up and activated at 09:32 Manila, then reloaded using the current D:/Logica Virtual Office. Native main PID 26788 and compiled main hash remained unchanged; no agent process restart, server change, device grant, credential change, publication or repost.

Live status/list checked again at 09:33 Manila: TikTok postingReady true, one existing job remains published, no new job. Evidence: `.workspace/marketing-refresh-20261209/{red.log,tests.log,typecheck.log,build-final.log,activation.json,live-verification.json}`. No commit/push performed.
