# YouTube Studio account detection

Observed: the owner's visible Logica Chrome shows the authenticated Studio dashboard, but the same profile in headless mode shows YouTube's browser compatibility notice. Existing account identity parsing correctly fails closed because it has no dashboard to read. Following the page's exact Skip to YouTube Studio link through the existing scoped MCP exposes the actual channel name and canonical ID; parser then succeeds unchanged.

1. Add a narrowly constrained compatibility-link reader with positive and hostile/absent-link regressions, plus a real-stdio account-check fixture that fails under current source.
2. Within the existing serialized, authorized account check, follow only the observed exact Studio compatibility URL once, then identify the real dashboard. No user-agent change, private API, login bypass, posting or account switching.
3. Run focused and full suite checks, typechecks/build and independent completion review; activate via authorized app restart and repeat the actual YouTube account check. Preserve profile, grants and task records. No commit/push/deploy or social post.

Primary workflow: GSD quick, inline implementation, scoped independent completion review.
