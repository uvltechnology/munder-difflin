---
status: incomplete
---

# Messenger Sales setup: implementation and activation status

## Current checkpoint — 2026-12-08 Manila

Public HTTPS/protected inbox and enabled/active systemd Sales service are live.
Meta Page identity, webhook verification/subscription and Gemini connection are
verified. Dedicated Logica Sales key in owner-approved UVL Tech project is saved
server-side; actual Gemini3.5 Flash-Lite selector tests passed (817 tokens, no
messages sent). FB/IG current-asset publishing OAuth grants now pass actual
token/identity/read/IG-limit checks for Logica and @logica_technology.

Meta app is now Published after the owner's explicit Live instruction. Existing
company privacy/deletion-instructions URLs were saved and Meta showed required
settings complete before publishing. Actual subscribed_apps200 confirms this app
and all four messaging fields. Public-customer access still needs an actual test.

Owner requested natural conversational Taglish and approved all3revised texts.
Knowledge approval and checked Business Suite coordination are now persisted.
Actual Sales mode remains draft,0 conversations/signed events, no tester receipt
or takeover yet. Owner said the personal test message will be sent later. No
customer reply or new social publication performed.

Owner requests actual conversations under each Sales employee and working
Marketing posting. Proposed extension is written in
docs/superpowers/specs/2026-12-08-sales-conversations-marketing-design.md and sent
and the owner approved it. Two implementation plans are written/self-reviewed;
latest priority is working replies/Live setup before that UI extension. Native
conversation views and server FB/IG publisher are not yet implemented. Existing
TikTok/YouTube MCP remains. No commit/push.
See ACTIVATION.md and the sanitized live proof JSON files in
.workspace/messenger-sales-20261207/.

## Earlier implementation and activation checkpoints

The owner confirmed24/7 server operation despite desktop/PC shutdown. Initial
inventory showed E-Invitation app1784460699260759 only; preserve it. The owner has
now completed creation of Logica Sales & Marketing app1193011863682218 under
business1272782111500087. Its actual dashboard was rechecked after the owner
returned control; it contains Messenger, Page and Instagram use cases among
several additional Ads/WhatsApp selections. No password/2FA was automated.

Created and self-reviewed the concrete architecture in docs/superpowers/specs/2026-12-07-messenger-sales-webhook-design.md. It separates cloud responder from desktop CLI sessions, defines draft-first verification, routine automatic activation, human takeover, conservative external-echo handling, source-approved knowledge, durable receipts and rollback. It flags the existing product brief as unapproved for customer copy and the official Meta access-doc discrepancy as something to verify against the actual app.

Owner approved the entire Messenger scope: Meta app, server, Gemini, protected
inbox and Lockon/Feldt/Mileina roles. Latest steering adds Marketing posting in
the same Meta app. FB/IG API publishing is possible; no live publishing backend
or permissions for that extension are established yet. It preserves exact
platform selection, media/caption/account/time approval and receipts. TikTok/
YouTube remain on their existing routes; do not silently remove browser MCP or
claim desktop-independent support for those platforms. WhatsApp/paid Ads are
not authorized by merely selecting extra app use cases.

Implemented services/messenger-sales with raw HMAC webhook intake, bounded Page-scoped persistence, SQLite deduplication/ownership, draft-first Gemini approved-answer selection, exact send approval and durable uncertain-write handling. Added protected same-origin hosted inbox, owner draft editing, takeover/resume, credential checks, Page subscription, readiness gates and read-only receipt reconciliation. Native Settings has one Sales Messenger entry storing only the public origin. Keys stay server-side. No npm dependencies added.

Final source verification:41 injected-provider tests pass both on Windows
Node24.14.1 and VPS Node22.23.5. Service syntax, web typecheck and production
build pass. Three-scope ultra-review plus independent fix addenda retain zero
findings, including migration-failure retry, ownership, retention, attachment
review, unknown-send controls, manual reply concurrency, paging and Page binding.
See .workspace/messenger-sales-20261207/review/TASKS.md and the final addenda.
The operator reviewer additionally exercised real worker/HTTP paths and isolated
UI logic, not browser rendering. Actual Meta/Gemini calls and browser inbox flow
remain unverified.

Staged reviewed service at /home/singaris/logica-sales with private external
state /home/singaris/logica-sales-data. PM2 logica-sales PID1911494 is online,
loopback3120 /health returns200 and anonymous /api/state returns401. Actual mode
is draft; data directory700 and config/admin-token/database600. No secret values
were printed/copied locally. Existing Stream PIDs715425/715433/715426 remained
unchanged. PM2 process list saved after preserving its old dump. No pm2 systemd
unit was found; reboot startup still needs privileged configuration/verification.
The temporary isolated VPS QA directory was removed after41 passing tests.

Owner supplied the hosting cPanel and explicitly asked the agent to add DNS.
Zone Editor nameservers ns1-4.mysecurecloudhost.com matched public delegation.
Confirmed no existing Sales record, added only sales.logicatechnology.com
A104.207.74.46, default TTL7200, then observed the exact saved row and success.
All four authoritative nameservers and Google's8.8.8.8 subsequently returned
104.207.74.46. Earlier Cloudflare/local negative cache may still propagate.

2026-12-08 Manila update: owner supplied the logged-in root Webuzo panel. Added
only the Sales addon domain with a separate public webroot and Let's Encrypt.
Registered the syntax-preflighted per-domain proxy via Webuzo Extra Configuration.
Actual loaded include is /usr/local/apps/apache2/etc/conf.d/sales.logicatechnology.com/sales.logicatechnology.com.conf.
Certificate verified without bypass, expires2027-03-07. Public GET health200,
root200, anonymous state401, canonical HTTP301 and ACME bypass200 verified.
Initial local negative DNS cache cleared after propagation. Browser login and
actual inbox rendering passed without displaying the private token.

Production Sales now uses its own enabled/active systemd logica-sales.service,
PID1918644, as singaris with read-only code/home and a private writable data path.
Standard PM2 startup attachment exposed a missing pidfile in the existing daemon;
removed only our unused startup unit and moved only Sales to its dedicated unit.
Stream PIDs715425/715433/715426 remain unchanged. No whole-server reboot test.

Connected only Logica in Meta's current-Page OAuth selector. Meta reports API
Page asset844378828769093; the old browser profile ID must not be substituted.
App1193011863682218 and Page token are persisted privately in draft mode.
Owner completed Meta password re-entry; App Secret saved privately and actual
API version v27.0 read from the app. Diagnosed Meta code100 missing read scope;
granted required Messenger/read/metadata/list permissions for current Logica only.
Real token/app/Page checks pass, protected check records Logica, Meta callback
verified and Page subscription persisted. Three generic reply drafts are saved
unapproved. Company AI Studio keys belong to UVL Tech Tier2; owner project/key
choice is pending, no key was revealed/created or added. Remaining: Gemini
key/model, approved answers, automation coordination and authorized tester
receipt/takeover/external access, including Meta App Review for public use.
No real client reply/model call, automatic activation, Git commit or push. FB/IG
Marketing publishing extension remains unimplemented. See ACTIVATION.md.
