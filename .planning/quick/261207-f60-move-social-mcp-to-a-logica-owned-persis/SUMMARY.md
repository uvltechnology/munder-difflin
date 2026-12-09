# Logica-owned persistent social browser

Approved change: social MCP uses an app-owned persistent Chrome profile, separate from personal Chrome. The pinned bundled guarded Playwright MCP launches visibly for owner login and headlessly for background employee work, reusing the same saved login. No personal cookies or extension credentials are copied.

Settings now has Open Logica browser / Open platform and Use in background. Employee actions pause during visible sign-in and transitions. Platform grants, account evidence and last verification remain separate; a new empty profile is not called signed in. Explicit Disconnect stops reconnect and keeps the saved profile.

Lifecycle switches serialize, wait for confirmed process exit before profile reuse and refuse active operations or unresolved prompts. Terminal app shutdown is bounded and never repeats pending writes. Explicit owner recovery can cancel a file selection or dismiss a dialog, bound to the exact displayed opaque prompt revision. Stale buttons cannot decide replacement prompts.

Validation: 123 focused tests pass, node/web typecheck passes, and a real installed-Chrome/pinned-MCP localhost fixture verifies visible login-cookie persistence into headless mode and restart, unfocused background clicks, actual guarded file upload, explicit chooser/dialog cancellation and rejection of stale cancellation. Final build and activation evidence are recorded in VERIFICATION.md.

Completion review used two independent scopes with three rounds and targeted remediation rechecks. Transport failure cleanup, headless prompt recovery and the stale owner-cancellation race were corrected. See `.workspace/logica/virtual-office/ultra-review/20261207-managed-browser/`.

Activated by authorized restart (runner41424/main24444): actual app-data browser MCP and Chrome run headlessly with the owned `social-browser` profile and no extension. Both existing personal Chrome main processes remain alive. Native MCP Settings confirms Connected, separate access/account/Last verified and Open platform controls; Facebook honestly shows Sign in needed in the empty new profile. Settings is left open. 13 active staff, 33 tasks, the D: office and platform grants are preserved; LVO-33 remains Blocked.

The actual social profile needs owner sign-in. Local fixture success is not a social account or publication receipt. No real post, new posting assignment, commit, push, deployment or installer release.
