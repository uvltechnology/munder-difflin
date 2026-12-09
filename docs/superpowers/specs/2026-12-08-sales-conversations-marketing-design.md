# Sales conversations in employee panels and server Marketing publishing

Status: owner approved this written flow on2026-12-08 ("Oo, ito ang flow").
The Messenger service is deployed; extension implementation/public posting are
still separate work and must be evidenced independently.

## Owner intent and success

The owner wants incoming Messenger inquiries to appear under the responsible Sales
employee, with the actual conversation and next action visible there. Marketing
must have a verified Facebook/Instagram API connection and a usable posting flow.
Sales must continue on the server while the desktop app and computer are closed.
Existing TikTok/YouTube browser connections remain available.

Verified on 2026-12-08 Manila: the protected Sales service is healthy and in draft
mode; Gemini 3.5 Flash-Lite passed two actual internal selection calls (817 total
tokens, no messages sent). The existing Page token now has pages_manage_posts,
instagram_basic and instagram_content_publish in addition to Messenger grants.
Facebook Logica is API Page844378828769093; its linked Instagram is
17841426572086528, username logica_technology. Identity, Facebook post read and
Instagram content_publishing_limit returned200. These checks are not a post receipt.

## Recommended approach

Keep one server as the source of truth and add focused native views. A browser-only
inbox would be quicker but would still make the owner leave the employee workspace.
Duplicating conversation state or using employee terminal sessions as the inbox
would make closed-desktop operation and human takeover unreliable.

### Sales employee view

- Lockon, Feldt and Mileina each gain a Client conversations view in their existing
  employee panel. Lockon receives new/unclassified inquiries; the selected approved
  answer routes the thread to Feldt for quotations or Mileina for booking inquiries.
  One thread has one current responsible role; a handoff preserves its history.
- The list shows a verified client name when available, otherwise Client plus the
  Page-scoped ID, latest message, time, unread marker, assigned employee and state.
  No guessed profile details. A shared Sales overview shows all three queues.
- Opening a thread shows actual inbound/outbound messages, draft, last receipt,
  attachment-review requirement and a specific next action. A saved draft is never
  called Replied. Read state is persisted by message/version so a new message makes
  the thread unread again without reviving old notifications.
- Manual replies, Take over and Resume Sales stay in the same protected server
  conversation. Draft approval names the exact client and exact reply. An outside
  team/bot reply pauses the conversation until explicit Resume Sales.
- The server uses the named Sales roles; a connected server is not proof that a
  local employee CLI is running. Staff indicators distinguish server queue activity
  from local AI-engine activity.

### Native connection boundary

- A one-time pairing code created in the protected inbox grants the desktop a
  revocable, narrowly scoped connection. Store only a hash on the server; encrypt
  the redeemed credential in the Electron main-process sealed store.
- The renderer receives sanitized queue/detail/status data through fixed IPC,
  never Meta/Gemini keys, the admin token, webhook verify token or a generic HTTP
  proxy. Restrict HTTPS origin, reject redirects, bound requests and validate
  response sizes. Customer content is rendered as text and is not an agent command.
- Employee queue reads are role-filtered. Owner actions remain explicit and
  revision-bound; a read credential cannot authorize a reply or post.
- Offline/error/stale states retain last-known data with a visible timestamp;
  they never show a fresh green connection based on cached success.

### Marketing posting

- Lichty gets one posting panel backed by the server: destination checkboxes,
  exact detected accounts, media order/preview, caption and Asia/Manila timing.
  An unspecified 'post' asks where; an explicit platform selects only that
  destination. 'All/lahat' still means all four platforms, not silently FB/IG only.
- Facebook/Instagram use the server API publisher. TikTok/YouTube retain their
  existing browser route and explicitly show that desktop/browser availability is
  required. Per-platform status and receipt stay separate.
- The server publisher supports Facebook text/photo/carousel/video and Instagram
  photo/carousel/Reels, with media-specific upload/processing checks. Unsupported
  formats get a precise blocker rather than a success badge or automatic fallback.
- Media are uploaded to task-owned private storage with size/type limits and
  content hashes. For Instagram fetches, use short-lived unguessable HTTPS media
  URLs bound to the approved object; never accept arbitrary server-fetch URLs or
  expose filesystem paths. Normalize image formats before owner approval.
- Approval binds exact accounts, ordered media hashes, caption, time and revision.
  Any edit invalidates it. A durable server job stores an attempt before the first
  provider write and checkpoints uploaded IDs/container IDs before publication.
- Recheck identity/grants immediately before writing. Timeout or restart after an
  ambiguous write becomes Needs verification; reconcile recorded IDs and do not
  create a replacement automatically. A published state requires provider ID and
  canonical permalink/read-back. Scheduling survives desktop closure.
- Do not repost an old approved package merely to test connectivity. The owner
  reviews a new exact test package before any public publishing test.

## Activation and preservation

- Preserve Meta app1193011863682218, current Page/Instagram asset scope and existing
  Business Suite automations. No Ads, WhatsApp, personal-account or future-asset
  activation is implied. Keep the unrelated Stream service/site unchanged.
- Sales answer catalog remains unapproved until the owner reviews the three exact
  drafts in OWNER-REVIEW.md. Complete a real authorized tester inbound/reply/receipt
  and human-takeover check before automatic mode. Public clients additionally need
  the actual Meta access/App Review/publish gates; developer tests do not prove it.
- No commit or push is authorized. Source/build/deployment/live activation are
  reported separately, with secrets omitted from artifacts.

## Verification

Meaningful tests cover role routing, persisted unread/message versions, denied
cross-role access, pairing expiry/revocation, renderer secret exclusion, reply
revision conflicts, human takeover, exact posting approval, media mutation,
multi-destination partial failure, restart/ambiguous-send reconciliation and no
blind retries. Use provider-injected tests before live calls, then actual UI
queue/detail checks and an owner-authorized tester/post receipt. Run node/web
typechecks and the affected production build after native changes. Perform an
autonomous ultra-review of the actual security/data-integrity diff before activation.
