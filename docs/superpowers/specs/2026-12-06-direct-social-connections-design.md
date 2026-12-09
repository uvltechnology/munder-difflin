# Direct social accounts and approved worker publishing

Status: proposed architectural design for owner review; not implemented. Existing local video editing setup is a separate completed configuration, subject to its measured QA limits.

## Owner requirements

Use Facebook, Instagram, TikTok and YouTube accounts supplied in `video-production/publishing/accounts.json`. Do not use Metricool or introduce a paid scheduler subscription. Existing workers prepare the package. Lichty owns scheduling and publishing after the owner approves the exact content and chooses a date/time. Use Asia/Manila. The owner needs plain connection status and proof of actual publication. Marina must offer a natural voice audition; Windows test narration is not a production voice.

## Verified starting point

The app has a sealed integration store, broker grants, generic API configuration, Questions, readable Reports and Triggers. It has no direct social OAuth/login connectors, no publisher and no approved-post state machine. All four supplied links are unauthenticated; the queue is empty/disabled. The existing Auto: running control manages agent message delivery and does not prove social publishing readiness.

Read-only native inspection on 2026-12-06 found one Meta app named E-Invitation, app1784460699260759, in Development mode, type None. Facebook Login and Instagram Graph API were offered as products to set up, not configured products. No app settings, tokens, permissions, mode, subscription or content were changed. Reuse must be assessed against its existing product purpose before any settings change; the design must not silently repurpose an unrelated production app.

## Selected approach and alternatives

Use official platform connections, durable approval records and a guarded publisher reached by Lichty. Reuse app Triggers to wake due work; the main process owns final validation and receipts. This serves the approved workflow without a separate scheduler subscription. Browser-only login automation is not a durable account connection and will not be presented as one. Managed publishing gateways are excluded by the owner; a fully managed gateway remains a possible later choice only if the owner revisits that restriction.

## Connection flow

Settings → Integrations → Social accounts shows a card per provider. Initial state is Not connected even when its public URL is saved. Each card has Connect/Reconnect, Test connection and Disconnect, plus provider requirements. Client app configuration must be present before login; otherwise show the exact missing setup with an official console link, not a fake successful Connect action.

Connect opens the official provider authorization page in the system browser. The owner selects the actual Page/channel/account and approves the requested access. Use provider-supported OAuth with state, expiry, one-time callback and PKCE where applicable. Redirects must be registered exactly and bind to a loopback interface where supported; do not expose the office publicly or reuse the renderer as a token endpoint. Meta/TikTok callback requirements may require an explicitly configured HTTPS callback service rather than inventing localhost compatibility. This prerequisite must be resolved before implementing the provider flow.

Store refresh/access tokens only in the existing sealed secret infrastructure under provider-specific uses. No token or authorization code in report files, prompts, logs, renderer state or worker settings. The renderer receives public identity, connection status, expiry and sanitized errors. Disconnect revokes where supported and removes the local grant; it does not delete published content.

Test connection performs a read-only identity and scope/capability check. Connected means authenticated, the returned platform ID matches the chosen intended account, required scope is available and the test succeeded. Show actual account name/handle, account type, last verified time and expiry/reconnect needs. Separate Connected from Can publish publicly: limited/audit/private-only access is visibly limited.

## Provider scope and limits

- Facebook: Page publishing only; verify actual Page and account permissions. A `profile.php?id=` URL alone does not establish Page type or access. Configure the appropriate Meta product and required Page permissions, then test identity without publishing.
- Instagram: supported Professional account publishing, with the login/product path and permissions selected from current Meta documentation. Do not silently convert a personal account. Verify the intended handle and capabilities.
- YouTube: Google OAuth plus YouTube Data API, authenticated channel identity and minimal required publishing/read scopes. A Gemini API key does not authorize a YouTube channel. Use resumable upload and preserve the returned video ID. Check current official requirements at implementation time rather than retaining obsolete quota/audit assumptions.
- TikTok: explicit limited/blocked capability until an eligible approved client is available. TikTok documents private-only posting for unaudited clients and says a utility for accounts the developer/team manages is not an acceptable audit use case. Do not promise public scheduled posting or evade this with a hidden browser bot. If the owner declines an eligible publishing integration, offer an exported ready-to-upload package and a visible manual-publication step; owner choice is required for that fallback.

## Approval, scheduling and worker responsibility

Lichty creates a post package containing exact asset bytes/hashes, caption/title, cover, destination platform IDs, visibility, disclosures and schedule/timezone. Graham and Tieria attach actual QA/content findings. Sumeragi consolidates; Setsuna presents the package through Reports and Questions. Owner choices: Approve and schedule, Request changes, Custom feedback. Approval is created by the trusted owner UI, not an agent-authored JSON field. Changes to any published field invalidate prior approval.

Durable states: Draft → In review → Approved → Scheduled → Uploading/Processing → Published, with Changes requested, Cancelled, Needs reconnection, Blocked and Needs reconciliation. Approval alone does not imply scheduling or publication. Enabling agent Auto does not enable publishing. Due work uses an app Trigger; require app-running/on-time behavior to be clear. If the app was closed/asleep, overdue work waits for owner confirmation or the explicit overdue policy rather than unexpectedly publishing on next launch.

Lichty requests the approved job through a restricted broker capability. The main process rechecks identity, approval hash, destination, schedule, account status and cancellation before the external write. Other workers have no publishing capability. Use durable per-platform job IDs, atomic state transitions and single-flight dispatch. On uncertain network outcomes, reconcile using saved upload/post IDs before any retry; do not blindly create duplicates. Never mark Posted without a confirmed platform receipt/ID. Partial success is represented separately for each destination.

## Owner-visible evidence

Connection cards show identity and last successful Test connection. Scheduled jobs show Lichty, exact revision, selected accounts, date/time/timezone and cancellation control. Published jobs show provider ID and public link where available; processing/private results remain explicitly labelled. Blocked jobs show actionable reasons and appear in Questions/Reports. Claims of reach or SEO rank are not inferred from successful upload.

## Acceptance and verification

Test wrong/stale callbacks, denied consent, state/PKCE validation, secret redaction, missing/expired tokens, identity mismatch, scope limitations, per-worker grants, approval invalidation, schedule/timezone conversion, app-offline/overdue behavior, duplicate dispatch, cancellation, uncertain upload reconciliation and partial success. Use mocked provider transports for error paths; live verification first performs identity-only tests. Real publishing occurs only for a separately owner-approved post. Security/data-integrity implementation requires completion review. No commit, deployment, paid service or public exposure is authorized by this design document.

## Primary references

- [Meta Page API](https://developers.facebook.com/docs/graph-api/reference/page/)
- [Meta Instagram API](https://developers.facebook.com/docs/instagram-api/)
- [YouTube videos.insert](https://developers.google.com/youtube/data/reference/rest/v3/videos/insert)
- [YouTube video implementation guide](https://developers.google.com/youtube/data/guides/implementation/videos)
- [TikTok content sharing guidelines](https://developers.tiktok.com/docs/en/content-sharing-guidelines)

Implementation must verify the current provider-specific OAuth/callback and permission details before choosing exact request parameters. This design is not evidence that any account is already connected.
