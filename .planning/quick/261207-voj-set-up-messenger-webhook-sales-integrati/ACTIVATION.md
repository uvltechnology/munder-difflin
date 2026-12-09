# Actual remaining activation steps

1. Done: owner created Logica Sales & Marketing app1193011863682218 and returned
   control. Actual dashboard rechecked. Existing E-Invitation stays separate.
   FB/IG posting was added to requested scope; selected Ads/WhatsApp use cases
   alone do not authorize paid Ads or WhatsApp activation.
2. Done: source review/fixes,41 tests Windows and Node22 VPS, private staging.
   Sales runs in draft mode under systemd (step6); Stream unchanged.
3. DNS added by agent with owner authorization in the supplied cPanel: Sales
   A104.207.74.46, default TTL7200. Zone nameservers match public delegation;
   all four nameservers and8.8.8.8 return the new address. Still need
   dedicated host is now configured using the owner's logged-in Webuzo panel.
   Let's Encrypt certificate is valid for sales.logicatechnology.com through
   2027-03-07. Apache syntax passes; public GET /health200, root200, anonymous
   /api/state401, HTTP canonical redirect301. ACME HTTP/HTTPS probe200 confirmed
   the renewal path bypasses Node; exact temporary probe removed. Local DNS now
   resolves too. Stream PIDs715425/715433/715426 remain unchanged.
4. Protected Sales inbox opened and authenticated in the real browser. Connected
   only the current Logica Page in Meta OAuth (not all/future Pages). Its current
   API asset ID is844378828769093; do not substitute the old browser-profile ID.
   App1193011863682218, Page token and App Secret are now saved privately. Owner
   completed Meta password re-entry. Actual app Advanced settings show v27.0.
   Initial /me failed with Meta code100 for missing pages_read_engagement. Granted
   pages_read_engagement/pages_manage_metadata/pages_show_list while preserving
   pages_messaging, current Logica Page only. Existing Page token inherited these
   grants and passes real identity/debug checks (app match, valid, expires_at0).
   Both actual provider adapter and protected server check returned Logica200.
   Owner's latest 'continue lang' accepted the recommended dedicated Sales key in
   UVL Tech/pces-inc-391103, Tier2. Created only Logica Sales key, preserved both
   existing keys, saved it through the protected server form. Gemini model
   gemini-3.5-flash-lite passed the actual server connection check and two internal
   selection calls: general inquiry -> inquiries; unsupported discount/payment ->
   none. Total817 Gemini tokens. No customer/tester message was sent.
   Three generic Sales drafts are saved but NOT approved; see OWNER-REVIEW.md.
   Existing Business Suite automation coordination still needs owner confirmation.
   Read-only inspection: Meta Business Agent says Not responding/Turn on agent;
   Auto reply, FAQ and Away message are off. Comment-to-message hm rent, Digital
   Invitation and hm are on, plus Lead reminder and Identify unanswered messages.
   Nothing toggled. External replies conservatively pause that conversation until
   Resume Sales; do not describe this as an unrestricted takeover from other bots.
5. Done: real Meta HTTPS callback verification and Page subscription persisted.
   Callback https://sales.logicatechnology.com/webhook. Subscribed fields are
   messages, message_echoes, message_deliveries and message_reads. Still need a
   real signed authorized tester message, one explicitly approved tester reply,
   Meta receipt, human takeover and developer/external access checks. The app's
   use-case UI states that public interaction needs App Review; no public-client
   capability is proven by developer-role testing.
6. Sales now runs under its own enabled/active logica-sales.service, PID1918644.
   The initial PM2 startup attachment failed because the existing41-day PM2
   daemon has no pidfile. Removed only the unused unit created during this setup;
   moved only Sales out of PM2 and saved the remaining Stream process list.
   systemd unit preflight passed. Automatic restart and boot startup are configured;
   no whole-server reboot was performed. Verify exact Page/model/delay/knowledge and choose
   Automatic replies. Until then this is an implemented draft-mode service,
   not a working24/7 client responder.

Public HTTPS, protected browser inbox, isolated boot-enabled system service and
real Gemini generation are verified. Actual status at2026-12-07T17:12:35Z is draft,
zero conversations, no signed incoming event, no approved knowledge, no tester
receipt/takeover. Automatic replies remain off.

Marketing connection update: added pages_manage_posts and instagram_content_publish
to the app use cases. OAuth retained Messenger/read/metadata grants and selected
only current Logica Page844378828769093 and Instagram17841426572086528
(@logica_technology), excluding personal/future assets. Existing stored Page token
inherits the grants; debug_token valid/app match200, Page+linked Instagram identity
200, Facebook post read200, Instagram publishing-limit200. No post was created.
The API rejected nested account_type with code100; corrected identity read to
supported id/username/name fields rather than guessing an account type.

Server FB/IG publishing and native employee conversation views need the proposed
extension in docs/superpowers/specs/2026-12-08-sales-conversations-marketing-design.md.
Owner approved the written design. Two concrete plans are now written under
docs/superpowers/plans/2026-12-08-sales-employee-conversations.md and
2026-12-08-marketing-server-publishing.md. No extension code implemented. Owner
then explicitly prioritized working replies and requested Live mode first.
Preserve existing TikTok/YouTube MCP. No Git commit/push.

2026-12-08 09:21 Manila: actual Meta Publish page was disabled solely for missing
Privacy Policy URL. Verified existing https://logicatechnology.com/privacy,
including its erasure/contact instructions; set that existing URL as privacy and
data-deletion instructions. Saved, observed "All required app settings are
complete", published as explicitly requested, and verified Published app status.
This is confirmed app publication, not proof of public-customer messaging access.
Fresh Page token/identity/read checks pass and GET subscribed_apps confirms this
exact app and all four messaging fields. No post/client reply was created.

Owner approved natural Taglish replies with "Oo, gamitin na". Exact3texts/roles
verified before knowledge approval; checked automation coordination saved true.
Actual config readiness now has only Receive a real signed tester message left.
Receipt/takeover proofs are false and conversation count0. Owner said the personal
test message will be sent later. Keep draft until the real test and receipt pass;
do not bypass proof gates to label it automatic.
