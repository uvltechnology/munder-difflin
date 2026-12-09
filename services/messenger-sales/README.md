# Logica Sales for Messenger

Independent single-Page server responder. It uses the Gemini API to select an
owner-approved answer, the Messenger Send API to deliver it, and a protected web
inbox for drafts, receipts and human takeover. Closing Logica does not stop this
service. This does not use browser MCP or a desktop Gemini CLI session.

## Requirements and current boundary

Node.js 22.13+ with `node:sqlite`; no npm dependencies. The existing VPS has Node
22.23.5. `npm test` uses injected providers and sends no real messages or model
requests. Source tests do not prove Meta permissions or public activation.

Required before live use:

- A dedicated Messenger Meta app and Logica Page access token with the actual
  permissions/access level required for this Page and its external clients.
- Public HTTPS callback and a valid certificate, Page subscription, signed event.
- Gemini API key and a model enabled for that key (billed separately from CLI).
- Owner-approved answers, coordinated existing Business Suite automations,
  and an authorized test proving reply receipt plus human takeover.

Do not reuse the existing E-Invitation developer app without a separate decision.
Do not seed answers from internal research that is marked owner-review-only.
Instagram and WhatsApp are outside this first activation.

## Local verification

```powershell
npm --prefix services/messenger-sales test
npm --prefix services/messenger-sales run check
$env:SALES_DATA_DIR = "$env:TEMP/logica-sales-local"
$env:SALES_PUBLIC_ORIGIN = 'http://127.0.0.1:3120'
node services/messenger-sales/src/start.mjs
```

Open that origin and sign in using the locally generated `admin-token` file in
the data directory. Keep that token private; never put it in a URL or chat.
Only a loopback origin may use HTTP. Public origins require HTTPS.

## Isolated deployment

Destination code: `/home/singaris/logica-sales/`; private state outside code:
`/home/singaris/logica-sales-data/` (0700, files 0600). Production uses the
dedicated `logica-sales.service` systemd unit, one process on loopback port 3120.
Do not modify Stream's code/database/port
3100 or restart its processes. The service generates a private inbox token and
verify token on first start. Default mode is draft; no automatic sending.

1. Review and upload this directory, excluding test runtime data. Run tests on
   server Node before starting the service. Do not copy any local production
   secrets or the entire repository.
2. Create only the private state directory with owner-only permissions. Preflight
   `deploy/logica-sales.service` with `systemd-analyze verify`, install it as
   `/etc/systemd/system/logica-sales.service`, then enable/start only that unit.
   It runs as singaris with read-only code/home and a writable private data path.
   Check its loopback `/health` and systemd active/enabled state. PM2 was used for
   initial staging; do not run both supervisors against the same data directory.
   Keep Stream's existing PM2 processes untouched. An enabled service is boot
   configuration, not evidence of an actual server reboot test.
3. Configure only `sales.logicatechnology.com` DNS A record to `104.207.74.46`.
   The root domain currently points elsewhere; leave it unchanged. The inspected
   SSH user cannot run passwordless sudo. Use the domain/server control panel
   to create the new host, certificate and HTTPS proxy. The active Webuzo domain
   include is `deploy/sales.logicatechnology.com.conf`; it preserves the ACME
   challenge route on `/home/singaris/logica-sales-web`. Validate the complete
   Apache config before a targeted reload. Never serve private code/data there.
4. Verify public HTTPS `/health`, TLS, and that `/api/state` returns 401 without
   authentication. Open the inbox and enter Meta and Gemini credentials there.
   They are never returned by the status API. No credentials belong in PM2,
   source, Git, command-line arguments, screenshots, or agent prompts.
5. Check the exact Page identity and Gemini key/model. Configure the callback
   `/webhook` and the generated verify token in the dedicated Meta app. Subscribe
   the Page to `messages`, `message_echoes`, `message_deliveries`, `message_reads`.
6. Coordinate the existing Business Suite responder. Send a message from an
   authorized tester; verify its signed receipt in this inbox. Save and approve
   exact Sales answers. In draft mode, review one reply, explicitly send to that
   tester, and verify the Meta message ID. Test Take over and a team reply in
   Business Suite; Sales must remain paused for that conversation.
7. Review Page, model, delay, approved answers and the readiness checklist; enable
   Automatic replies only after those checks. Test an eligible external account
   separately; a developer-role test alone does not prove public access.

The native Logica Settings → Sales entry connects employee inboxes to this fixed
HTTPS service. In the protected inbox, open **Connect Logica desktop** and create
a one-time code. Paste it in Settings → Sales. Codes expire in five minutes;
desktop access expires in 30 days and can be revoked in the protected inbox.
The desktop credential is encrypted by the OS and never exposed to the renderer.
It can read the selected Sales queues and save Read state; it cannot change
configuration, approve, or send replies. Meta and Gemini secrets stay on the server.

Open Lockon (inquiries), Feldt (quotes), or Mileina (booking) → **Client
conversations**. Cards show unread counts, each thread shows the latest message,
assigned employee and next action, and opening a visible conversation acknowledges
only the displayed incoming messages. Opening a card alone does not mark Read.
Older conversations/messages have explicit paging. **Open reply box / review
reply** opens that exact conversation in the protected inbox for owner replies,
takeover and approval. The server receives messages while the desktop is closed;
it does not need the employees' desktop CLI sessions running.

## Operation and rollback

New inquiries wait five minutes by default. After a confirmed Sales service answer,
follow-up messages wait 15 seconds (quiet time resets with each incoming message).
Human takeover/resume and 24-hour inactivity reset the first-inquiry wait.
Gemini composes short Taglish replies from the approved business guide and conversation.
With owner-approved website pricing enabled, Feldt lists the current published
Website E-Invitation packages and matching add-ons from the fixed official catalog,
with https://e-invitation.online/pricing/. The catalog is validated and cached for
15 minutes; unavailable or changed pricing requires team review. Custom quotes,
discounts, payment confirmations and availability still require team review. Missing knowledge
and attachments need owner review. Team/outside replies pause that thread until
Resume Sales. Meta's reply window is checked again before each send.

An uncertain send is never retried automatically. Use Check uncertain receipt,
then inspect Business Suite if no unique receipt is found. Do not create another
service instance against the same state directory or start a second responder.
Keep a single active instance during upgrades. Stop only `logica-sales.service` before
copying a consistent state backup; all credentials/client records are private.
An online SQLite backup is also valid; do not copy a live SQLite file alone.
Use an authorized administrator for `systemctl restart logica-sales.service`.
Do not assume sending SIGHUP restarts an `on-failure` systemd unit: systemd can
classify that signal as a clean exit and leave it inactive.

For rollback choose Drafts for review or Paused in the protected inbox. Paused
stops model generation and routine Sales sending; explicit owner-written replies
remain available. To stop the server use `systemctl stop logica-sales`; Business Suite
continues independently. Never run `pm2 restart all` for this service.

Message content is retained 30 days, receipt/deduplication metadata 90 days.
Human takeover and unresolved sends must not be removed by retention. Review
data storage and business retention needs before public activation.

Cards and Sales inbox navigation show separate unread, total chat and needs-answer
counts. Read does not mean resolved. New messages and role handoffs produce an
in-app notification with an Open employee action, without acknowledging messages.
Only conversations with an incoming client message enter these queues. Page-only
outgoing echoes stay in the audit history. Staff-handled threads ending only in
a closing acknowledgment show Handled by team; Sales stays paused until Resume
Sales. An unanswered question or new attachment keeps its attention indicator.
Actual attachment holds show Review attachment and remain protected until reviewed.

Facebook/Instagram identity and permission status in desktop settings comes from
the Sales server through Meta Graph API, not the local browser. Verified account,
posting permission presence and last verification are separate. This read-only
status does not implement or prove a successful server-side publishing operation.
TikTok and YouTube retain the separate Logica browser workflow.

Website-first answers: Lockon/Feldt use the fixed official e-invitation catalog
for public packages, pricing, inclusions, RSVP/dashboard, photos, music, maps,
sharing, revisions and turnaround. Common answers are deterministic and consume
no Gemini tokens. Public catalog and compiled answers are saved in private server
metadata for 15 minutes and validated again on restart; expired data must refresh
or require review. No customer text/name/date/image is stored in the reusable cache.
Other e-invitation generation receives the current website guide in place of the
older guide; missing facts still require the team and model calls use tokens.
AI preparation holds retain a confirmed follow-up delay on resume; actual human
or attachment takeover/resume still resets the first wait.
