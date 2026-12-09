# Logica-owned social browser

Owner-approved direction, December 7, 2026: saved login and separate social tabs owned by Logica, while the owner continues using personal Chrome.

The existing pinned, bundled Playwright runtime launches installed Chrome with a separate `social-browser` user-data directory under Logica's app data. It does not attach through the extension, use its token or copy personal Chrome credentials/cookies. A single runtime serializes all platform activity and owns profile lifecycle.

Open Logica browser (or Open Facebook/Instagram/TikTok/YouTube) switches to a visible owner sign-in window. Employee browser actions pause. The owner signs in, handles any verification, then chooses Use in background. The owned browser closes gracefully before the same persistent profile opens headlessly. Per-platform account checks must verify the new profile; old extension results do not count. Explicit Disconnect preserves the saved profile but stops automatic reconnect.

The one active profile is never opened by concurrent browser processes. A pending chooser/dialog or failed close blocks a mode transition rather than accepting a dialog, killing personal Chrome or making an automatic write retry. Existing action epochs and per-platform grants remain authoritative.

If a reserved prompt is left in the background, the owner sees Cancel file selection / Dismiss browser dialog in Settings. This explicit owner action can only cancel the exact pending chooser or dismiss its dialog; it cannot accept a dialog, supply files, publish, or decide a replacement prompt. Mode changes themselves never cancel anything. Check existing results before retrying any post.

The UI distinguishes Logica browser transport/mode, employee platform permission, active account evidence and Last verified. First-time sign-in is required. Login expiration or platform challenges may require the owner again. This is a website session, not a promise that every social platform will accept every automated action.

Exact media/caption/account/destination/time approval remains required. No real post is performed for engineering tests. Local acceptance covers headless clicks and uploads while personal browser activity does not matter, and persistence from visible login to background/restart. Real platform sign-in and an actual publication receipt are separate gates.

References: [pinned Playwright MCP profile and headless options](https://github.com/microsoft/playwright-mcp/blob/v0.0.84/README.md), [extension background focus failure](https://github.com/microsoft/playwright/issues/44096).
