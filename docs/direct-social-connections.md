# Direct social accounts and approved posts (retired)

The owner replaced this approach on December 6, 2026 with ordinary website access through a logged-in Chrome session. Social API/OAuth screens, main-process entry points, publishing broker routes and preload methods have been removed from the active source. Existing durable records and encrypted credentials are retained; provider grants and developer apps are not deleted.

The remainder describes the retired implementation for recovery only. The replacement is documented in `docs/superpowers/specs/2026-12-06-logged-in-browser-mcp-design.md`. Four separate browser MCP servers and indicators are active locally. Actual Lichty Gemini Flash calls verified all four intended accounts on December 6, 2026; current-profile automatic Chrome reconnect after restart also passed. The header includes per-platform status icons. See the current MCP verification record in `.planning/quick/261206-iqx-replace-social-api-integration-with-logg/VERIFICATION.md`. No real post/upload or final standalone installer release. Normal Reports owner review remains available.

Open Settings → Integrations → Apps and services → Social accounts. Public profile links are only destination hints. A connection is ready only after a read-only test checks the actual account ID, account type and granted permissions. Client app settings are staged until Settings Save; Connect, Test and Disconnect are immediate. Secrets stay in main-process sealed storage and are never given to workers.

YouTube uses an owner-created Desktop OAuth client with the YouTube Data API enabled, an expected channel ID, the system browser, S256 PKCE and a five-minute temporary 127.0.0.1 callback. The force-ssl scope permits identity reads, uploads and the final visibility update. Expired Google access tokens refresh in main when a refresh token is available. A failed refresh requires reconnecting.

Facebook and Instagram require their registered Meta product/app configuration, app secret, exact Page/Professional account ID, Graph API version and supported registered HTTPS callback receiver. This implementation does not deploy or expose a callback service. Without that receiver they show the exact setup blocker and do not start a pretend login. Personal Facebook profiles are unsupported. Instagram requires a Professional account; local resumable video upload additionally requires Facebook Login for Business. TikTok public posting remains blocked: its current guidelines exclude private utilities for accounts a team manages, and unaudited clients cannot publish publicly. No browser automation fallback is provided.

Reports & outputs → Social post review & schedules is separate from report archive and memory controls. Choose a date/time in Asia/Manila, then import a prepared post JSON file. Import only creates an unapproved draft. Preview the exact video/cover and review the entire copy, destination IDs, visibility, disclosures, hashes and schedule before clicking Approve exact revision and schedule.

Workers prepare a file with this shape (paths must resolve within the active office):

```json
{
  "mediaPath": "D:/Logica Virtual Office/video-production/exports/approved-video.mp4",
  "coverPath": "D:/Logica Virtual Office/video-production/exports/approved-cover.png",
  "title": "The complete reviewed title",
  "caption": "The complete reviewed caption",
  "destinations": [{ "provider": "youtube", "platformId": "EXACT_CHANNEL_ID" }],
  "visibility": "public",
  "disclosures": { "madeForKids": false, "synthetic": false, "paidPromotion": false }
}
```

The owner selects the schedule during import. `coverPath` is optional. Imported approval flags, tokens and worker-authored readiness claims are ignored. Maximum video size is 512 MiB. A source/cover/copy/destination/time change requires a new revision and owner approval. Unsupported platform choices block before upload; Meta custom covers, child-directed/synthetic/paid-promotion options and non-public visibility are currently unsupported rather than silently dropped.

Keep Logica open and the computer awake. Triggers delivers the approved job once to the registered Lichty ID. Lichty calls `POST $MD_BROKER_URL/social/publish` with its existing broker capability and JSON `{"jobId":"..."}`. The body cannot select the worker identity, change approved content, or approve a job. `POST /social/resume` can continue a saved session, with the same checks, without creating another upload. No unbounded worker polling is needed.

There is a 90-second start window; an already-started attempt may continue for up to fifteen minutes while the app stays awake. Jobs missed at boot/wake are held for owner review. Processing/upload outcomes can require read-only reconciliation and a new owner decision; a delivery acknowledgement is never publication proof. Authorize existing attempts to continue now gives Lichty fifteen minutes to continue the same approved revision and saved attempts, including after an interruption, without authorizing a new upload. Cancel prevents unstarted writes, but a provider may already have accepted an in-flight operation. Its returned IDs are retained for reconciliation. Previously published destinations retain their receipts. Prepare remaining destinations at selected time includes only destinations with no started attempt; uncertain uploads cannot be silently replaced.

Approvals and attempts are atomically stored under app data, outside worker-authored briefs. A sealed main-only HMAC key detects modified/corrupt records; damage is retained and fails closed. The existing Electron single-instance profile owner serializes synchronous mutations across windows; there is no persistent mutation lock to strand recovery after a crash. Do not manually edit these records or run another writer against the same app profile.

YouTube first uploads privately, preserves its resumable session/video ID, waits for processing, applies the exact supported cover and disclosures, then submits visibility. The final read must match the destination channel, title, caption and visibility. Meta preserves upload/container IDs and verifies actual post identity and status. Each destination shows its own processing state, blocker or real platform ID/link. Unknown outcomes never start a second create automatically.

No account has been connected and no live upload/publication is established by this source change. Owner provider setup/login, app activation and a separately approved real package are external verification gates. Natural voice auditions remain required before a complete production video; diagnostic Windows narration is not production approval.

Official references checked 2026-12-06:

- [Google desktop OAuth / PKCE](https://developers.google.com/identity/protocols/oauth2/native-app)
- [YouTube resumable uploads](https://developers.google.com/youtube/data/guides/using_resumable_upload_protocol), [video updates and scopes](https://developers.google.com/youtube/data/reference/rest/v3/videos/update)
- [YouTube November 2, 2026 policy change](https://developers.google.com/youtube/data/revision_history), [quota and compliance guidance](https://developers.google.com/youtube/data/guides/quota_and_compliance_audits)
- [Meta manual login](https://developers.facebook.com/documentation/facebook-login/guides/advanced/manual-flow), [video publishing](https://developers.facebook.com/documentation/video-api/guides/publishing), [Instagram publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing)
- [TikTok sharing and eligible-client rules](https://developers.tiktok.com/docs/en/content-sharing-guidelines)
