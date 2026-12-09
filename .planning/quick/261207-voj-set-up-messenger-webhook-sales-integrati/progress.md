# SDD ledger — plan: docs/superpowers/plans/2026-12-07-messenger-sales-webhook.md

Owner explicitly requested continued setup after the design. Execute inline using GSD quick tracking. Existing unrelated edits and services are preserved; no commit/push. Retain evidence because no commits are authorized.

Pre-flight: protocol+store -> worker+HTTP -> dashboard share revision-bound conversation IDs; all outbound destinations derive only from persisted configured Page/client IDs. Configuration approval/hash changes invalidate old drafts. No conflicts found.

Ruling: v1 automatic text is selected from approved response snippets rather than unconstrained Gemini text — prevents fabricated prices/business claims; unusual inquiries need the owner rather than an invented answer.
Ruling: use a protected same-origin web inbox and a single Logica Settings entry first — keeps the 24/7 server independent and secrets out of Electron renderer; live inbox controls open in browser rather than duplicate native controls.
Discovery: sudo requires a password; do not attempt system/proxy/DNS changes with alternate credentials. Prepare exact configuration before requesting the remaining access.

Implemented protocol, SQLite store, protected configuration/provider adapters,
worker, authenticated HTTP dashboard and native Sales settings entry. Initial
26 provider-injected tests passed. Four additional recovery tests reproduced
real failures before fixes; all30 now pass. Service syntax, web typecheck and
production build pass. No dependencies installed or real provider calls made.

Autonomous ultra-review is running with three focused independent reviewers
(boundary, durability, operation). Source frozen for discovery/cross-review.
Deployment assets are concrete but not applied. Public DNS recheck still NXDOMAIN;
server listener recheck shows Stream3100 and no3120 listener. Meta password/manual
step remains pending. No credentials, client messages or deployment performed.

Later checkpoint: all completion findings/follow-up migration defect fixed and
independently rechecked,41 service tests pass both Windows and isolated Node22 VPS.
Reviewed service staged privately on3120 in draft mode, health200/auth401, private
files; Stream untouched. Owner created Sales & Marketing Meta app and asked to
include FB/IG API posting. Owner then authorized agent DNS setup in supplied
cPanel. Added only Sales A104.207.74.46 TTL7200 after absence check, observed saved
success, verified all four authoritative nameservers plus8.8.8.8. HTTPS probe
still fails hostname validation. Required input pending: VPS Webuzo/admin panel
URL/access for certificate/proxy/startup; SSH lacks passwordless sudo. No public
HTTPS, real client/model send, grant, commit or push.

2026-12-08 Manila: owner supplied authenticated root Webuzo access. Sales-only
addon domain, separate webroot, Let's Encrypt and per-domain proxy applied after
Apache syntax preflight. Strict public TLS health200/root200/auth401, canonical
HTTP301, ACME bypass200 passed; probe removed. Actual protected inbox rendered
and signed in without exposing its token. PM2 startup failed due to existing
daemon's missing pidfile; isolated Sales under validated enabled/active systemd
unit instead, removing only our unused PM2 unit and Sales PM2 entry. Existing
Stream PIDs unchanged. No server reboot. Connected only current Logica Page in
Meta OAuth, generated/saved Page token with app/API Page identity through protected
form. Meta requires owner password re-entry for App Secret; dialog waiting. No
Gemini key/model, approved answers or live reply; Marketing publishing not yet
implemented. This is deployed draft-mode infrastructure, not activated client AI.

Owner returned after completing Meta password re-entry. App Secret transferred
through protected fields, without display. Actual Meta API version v27.0 read
from Advanced settings. Real read-only diagnosis found missing Page-read scope;
updated only Logica's current-Page permissions for Messenger/read/metadata/list.
Existing token now passes /me, debug_token, actual adapter and protected server
check. Meta callback verified and Page subscribed to all four required fields.
Remote one-time diagnostic removed. Three generic Sales replies saved UNAPPROVED.
Google AI Studio signed in to company account but keys use UVL Tech Tier2; owner
project/key choice requested asynchronously. No Gemini key accessed/created,
model call, customer/tester message, automatic mode or publishing performed.

2026-12-08 continued: owner accepted recommended dedicated Sales Gemini key in
UVL Tech by asking to continue. Created Logica Sales key only, saved through the
protected inbox; real model check200 and two tiny generateContent/selector tests
passed using gemini-3.5-flash-lite (817 total tokens, no client data/sends).
Owner reiterated per-employee actual conversations and working Marketing posting.
Granted only pages_manage_posts/instagram_basic/instagram_content_publish on top
of existing scopes, current Logica Page+logica_technology only. Stored Page token
passes real scope/app checks, Facebook read and linked IG identity/limit checks.
No post or client message created. One-time remote diagnostics removed after use.
New written extension design prepared and sent for owner review; native conversation
view/server publisher are not implemented. Fresh status: draft,0 conversations,
no signed tester event, knowledge unapproved, suite coordination unconfirmed,
no receipt/takeover. System service active, public health200. No commit/push.

Owner approved extension flow; two implementation plans written and self-reviewed,
no extension code yet. Latest steering prioritizes Sales reply activation first.
Rechecked Page identity and actual subscribed_apps200/all four fields. User asked
Live; Meta Publish was disabled for missing privacyURL. Verified existing company
privacy/erasure contact page, saved URLs, published and observed Published status.
No App Review/public-client capability inferred. Natural Taglish catalog revised
in protected UI, then explicitly approved by owner. Compared exact text/roles
before protected API approval; automation coordination checked and saved true.
Actual readiness now only lacks real signed tester event plus receipt/takeover.
Owner has not sent the requested test yet. Automatic mode remains draft. No sends,
posts, commit/push or unrelated service changes.

2026-12-08 Sales UI execution: user approved unread cards/list/detail, assigned role, next action and fallback countdown. Execute existing employee-conversations plan inline. Ruling: native credentials remain read-only; exact owner reply/approval stays in protected conversation with a direct link. New contextual engine request remains pending after this prioritized UI task. RED: five new queue/pairing/view-model tests fail for missing interfaces. Baseline preserved under .workspace/sales-ui-20261208/base. No commit/push.

2026-12-08 Sales UI verification/activation: reviewed implementation passes49 service tests,21 native Sales/card/recovery tests,7 final health/addendum checks, both typechecks and final build. All review survivors fixed and independently rechecked. Reviewed service source deployed with consistent private backup. Initial SIGHUP mistakenly left the on-failure unit inactive; recovered health immediately, then owner renewed Webuzo admin access and the existing enabled systemd unit was restored running PID2014136. Temporary process stopped, Sales/Stream200. Same native dev profile/D: office restarted runner52372/main49244. Sumeragi saved session resumed; a real reply-only recovery check returned 'Sumeragi online' and saved context. Green health observed; stale prior-exit error corrected. Device-access confirmation/pairing and actual signed Messenger receiving remain pending. Draft mode,0real conversations, no customer/social send, commit or push. Details: SALES-UI-SUMMARY.md.

2026-12-08 11:38 Manila: owner approved read-only device access. Actual protected-web one-time code and native Settings pairing completed. Lockon/Feldt/Mileina all Connected; server verifies one 30-day scoped device. Sales/Stream200, anonymous401, draft0conversations/no signed event. Original layout restored; Lockon inbox left open. No client/social send or source change in activation. See pairing-proof.json and SALES-UI-SUMMARY.md.
# 2026-12-08 11:56 Manila - Missing app webhook fields repaired

12:42 ongoing extension: owner requested real client names, image previews and
clear unread numbers; reaffirmed previously approved conversational Gemini and
automatic fallback replies. Source now adds provider participant-name lookup,
private durable cache, typed names, image-only Meta CDN previews/retention and
number pill; contextual draft engine and safe role handoff are integrated.
Initial76service/9native tests, typechecks/build passed. Small three-scope
ultra-review/cross-review retained3reply findings; closure in progress. Actual
owner-only approved draft sent once at04:42:09Z with a real Meta receipt; actual
Take over now holds thread human. Production remains old/draft until reviewed
source deployment and readiness checks. No automatic client access claim:
Meta pages_messaging still Ready for testing / Add to App Review.

12:23 update: owner sent the fresh test at12:21:35.003; signed webhook event
recorded at12:21:36.543. Real server1conversation/inquiries1unread and native
Lockon1unread/New/exact message+time/Waitingforteam verified. Left thread unopened
so owner unread state is preserved. Actual intake now proven; draft retained,
no client send, reply receipt/human takeover tests still pending.

Owner reported that the real test sent at11:43 did not appear in either inbox.
Graph API confirms the exact owner test exists on the configured Logica Page;
the Page token and Page-level subscribed_apps/fourfields are correct. The app
subscription had an active verified callback but no fields at all. This prevented
message events from being subscribed at the app layer. Narrow app/subscriptions
POST added messages/message_echoes/message_deliveries/message_reads, preserving
the callback and other subscriptions. Fresh GET confirms all four v27.0fields;
Meta reverified the public callback. No service restart or source change, no
client send, mode remains draft. Fresh owner test requested; do not mark actual
delivery fixed until signed event/native unread are observed.
Evidence: .workspace/sales-ui-20261208/webhook-fields-proof.json.


2026-12-08 13:13 Manila: Sales names/images/contextual reply extension completed in existing quick workflow. Actualname John Ronald Robillos, unread1->Read0 in native, boundedMetaCDN previews, explicit Sales routing, contextualGemini guard/repair. Final99service (Windows+VPSNode22),9native, bothtypechecks andfinalbuild green; 3scopeultrareview+closures0retainedHigh/Medium. Exact11sourcehashes deployed viaWebuzo supervised systemdrestart/privatebackup, PID2043380. Sales/Stream200, protectedanonymous401, pairingpreserved. Modeauto revision11 withapprovedcaptionfacts+officiallinkguide. Actualnewownerinquiry resumed05:08:07Z andautomaticcontextualreply Sent05:13:12.250Z withMetareceipt; nativeSent/receiptobserved. Realimageintake/display remainsuntested (noimageyet); Meta pages_messaging stillReadyfortesting/AddtoAppReview, publicclientAdvancedAccessnotproven. Nocommit/push/nosocialpost. Details: SALES-CLIENT-DETAILS-SUMMARY.md.
