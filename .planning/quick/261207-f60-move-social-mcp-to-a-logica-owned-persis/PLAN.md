# Logica-owned social browser

Approved scope: replace the shared personal-Chrome extension transport with one Logica-owned persistent browser, saved login and separate platform tabs. Keep all worker grants, exact posting approvals, account verification, task/report records and uncertain-publication safeguards.

1. Launch pinned bundled Playwright with an app-data-only profile. Use visible mode for owner login and headless mode for background work. Never copy personal Chrome cookies/passwords or use the extension token.
2. Serialize visible/background transitions and gracefully close the owned browser before reusing its profile. Refuse transitions during unresolved actions/modals. Do not close personal Chrome.
3. Expose owner-only Open platform / Use in background controls. Clearly distinguish browser connection, manual sign-in mode, per-worker access and verified accounts. Pause employee actions during owner login.
4. Verify persistence across visible/background/restart, background click and file chooser upload using a local fixture. Run relevant unit tests/typechecks/build and independent risk-focused review. Real social sign-in and posting remain separate acceptance gates; do not publish merely to test.

Execution: GSD quick, inline with scoped lifecycle/UI implementation workers and completion review. No commit, push, deployment or unrelated edits.
