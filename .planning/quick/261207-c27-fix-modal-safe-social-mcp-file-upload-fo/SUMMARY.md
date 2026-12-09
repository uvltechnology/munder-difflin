# Fixed Lichty's modal-blocked browser MCP

LVO-33 correctly reached the signed-in Facebook Page but could not upload: BrowserSession inserted browser_tabs/focus and snapshot around every action, while Playwright MCP rejects those ordinary tools during fileChooser/dialog state. The 15-second connection probe had the same conflict.

The bridge now reserves a modal and only forwards its matching continuation, holding incompatible actions and background probes. A narrow app-owned launcher retains the exact upstream Tab/Page/modal object and generated ID, verifies it after asynchronous filename resolution and immediately before file/dialog operations, and preserves upstream schemas/workspace file checks. Structured trusted metadata replaces dialog-text control decisions; caller-supplied binding metadata is stripped. Explicit verified modal absence reconciles read-only and never retries a write. The wrapper and pinned MCP/core dependencies ship together; no unguarded fallback exists for modal continuation.

Changed scope: BrowserSession, browserRuntime, one packaging resource entry, new guarded adapter, focused modal/adapter fixtures and runtime tests. Unrelated earlier checkout changes preserved. Messenger functionality was not implemented.

Evidence: original regression tests failed before correction; final 75 targeted tests, node/web typechecks, build, actual installed upstream isolated local Chrome chooser/dialog smoke, three-round independent review plus remediation rechecks pass. Exact source/boundary details are in VERIFICATION.md and `.workspace/logica/virtual-office/ultra-review/20261207-modal/`.

Activated through the previously authorized graceful restart using the same LogicaVirtualOfficeDev profile and D: office. Main28368 runs the guarded child1376; native Chrome status is Connected. Lichty remains Gemini Flash. His existing LVO-33 remains Blocked awaiting the normal owner/coordinator continuation; a successful real post/upload through his new session has not been claimed or tested here. No duplicate posting request or forged success receipt was made.

No commit, push, deployment, installer release, new credentials/grants, or real social publication.
