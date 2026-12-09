# Modal-safe social MCP

Scope: fix the app bridge blocking Lichty's Gemini file upload, preserving provider isolation, grant revocation, and no automatic retry of uncertain writes. Messenger remains read-only/out of scope. Work inline in the existing dirty checkout; no commit, push, deployment or real customer/public actions.

Evidence: real LVO-33 receipt reports a fileChooser modal after Photo/video. Installed Playwright MCP 0.0.84 rejects browser_tabs and snapshot during a modal; only its matching clearing tool can proceed. BrowserSession currently adds both before each upload and a 15-second connection check also probes tabs.

1. Reproduce through the real BrowserSession and a stdio fixture matching the installed modal contract; verify failing tests.
2. Reserve the modal for the verified provider and allow only its clearing tool without tab/snapshot preflight. Hold background probes and other actions until resolution; retain grant/epoch checks and verify the platform after resolution. Do not retry writes.
3. Run focused browser/security tests and typechecks/build. Independently review the incremental diff for modal lifecycle and access isolation. If available, validate with installed upstream MCP in an isolated local test browser, no social sites or real media.
4. Activate via the previously authorized graceful restart only if safe; do not redispatch LVO-33 or assert it posted. Record source/runtime/real-post verification separately.
