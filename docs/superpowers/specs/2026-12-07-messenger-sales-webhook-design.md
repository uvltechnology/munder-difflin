# Logica Messenger Sales: server-based responder

Status: owner approved implementation; source verified and server staged in draft
mode. Public activation remains incomplete. See the GSD quick summary for current
evidence and the subsequent Marketing extension request.

## Confirmed purpose

The owner uses Meta Business Suite and wants Logica Sales to answer Messenger inquiries when neither the owner nor the existing responder has answered. The latest explicit choice is 24/7 on a server, including when Logica is closed and the owner's computer is off. This supersedes the earlier desktop-open-only choice.

Keep Meta Business Suite as the owner's normal inbox. Logica should show who owns a conversation, its latest action and whether it needs the owner. Cloud-generated replies consume the configured model's API usage. Desktop CLI sessions cannot provide this service while the computer is off.

## Verified starting point, 2026-12-07

- Existing Logica workspace and D: office remain intact; its generic inbound webhook implementation currently supports GitHub, Linear, Telegram and custom payloads, not native Messenger verification/events.
- The signed-in Meta developer portal lists one app, E-Invitation (1784460699260759), in Development mode, Type None. Do not silently repurpose it. A new dedicated Logica Sales app is proposed; no app has been created yet.
- The existing Singaris VPS is reachable using its established SSH configuration and strict host checking. It runs Node.js 22.23.5. The existing Stream process listens on 127.0.0.1:3100; port 3120 is not listening at inspection time.
- logicatechnology.com currently resolves to a different server than that VPS. sales.logicatechnology.com did not resolve in the current A-record lookup. A dedicated DNS record and valid TLS endpoint are deployment prerequisites; do not change the root domain or existing site routes.
- D:/Logica Virtual Office/product-briefs/e-invitation.md explicitly says it is for owner review, must not be quoted to customers before review, and does not mark pricing as owner-approved. It cannot silently become the auto-reply knowledge base.

## Selected architecture

Use a small independent Node service on the existing VPS rather than the desktop tunnel. The desktop tunnel stops with the computer and its ephemeral address is unsuitable for the confirmed availability requirement. A managed third-party automation service would add a separate account/subscription without being necessary for this first implementation.

Proposed deployment identity:

- Service source in this repo: services/messenger-sales/.
- Remote code: /home/singaris/logica-sales/.
- Remote state: /home/singaris/logica-sales-data/, outside the checkout.
- PM2 service: logica-sales, under the existing unprivileged singaris account.
- Bind only to 127.0.0.1:3120, behind the server's HTTPS reverse proxy.
- Proposed public origin: https://sales.logicatechnology.com. Confirm domain control and configure only this new subdomain at deployment.
- Separate persistent database, secrets and logs; no changes to the existing Stream database, process, port or business data.

Meta sends signed events to the public service. The service acknowledges persisted deliveries promptly, queues bounded work and uses Gemini API server-side to draft replies. Send API handles outbound Messenger replies. Logica connects to the service's authenticated status/control API when open; desktop availability does not control server availability.

## Ownership and sales behavior

Lockon handles initial consultation. Feldt handles quotation/follow-up cases and Mileina booking/handoff cases. These are server role configurations derived from the existing role descriptions, not claims that sleeping desktop employees have active CLI sessions. The UI must explicitly label server-side work and show actual response receipts.

Every conversation has one active owner: Sales AI or human. Every new inbound message starts a configurable grace period, initially five minutes, before an automatic reply is eligible. Recheck ownership, newer incoming/outgoing messages, messaging-window eligibility and the active knowledge revision immediately before a send.

An observed owner/team response or explicit Take over pauses automation for that conversation. Resuming Sales is deliberate. No reply based only on a stale timer is allowed. Duplicate incoming deliveries do not produce additional drafts or sends. New messages coalesce by conversation and supersede an older unsent draft.

Meta Business Suite greeting/FAQ automations must be inspected before enabling automatic replies. Do not assume a webhook reliably distinguishes every native automation from a human reply. Unknown external outbound echoes pause Sales conservatively. The owner can choose a coordinated single-responder configuration after a real test; existing automations are not disabled silently.

## Content and activation

Initial mode is setup/draft, with automatic sending disabled until the Page, webhook, API permissions, model, approved knowledge and takeover behavior pass a real authorized test. No unsolicited client test messages.

Owner-approved knowledge is a separately versioned sales catalog, not the whole office memory. Only approved products, factual claims, prices, terms and contact routes may be used. The initial inquiry flow can collect event type/date and requirements; it must escalate discounts, unavailable facts, complaints, payment verification and booking commitments. Missing knowledge is Needs your attention, not invented sales claims.

The final activation screen must show the exact Page/account, model, five-minute grace period, active role rules, approved knowledge revision and selected mode. Changing to automatic mode authorizes replies within those standing rules; it does not require an approval prompt for each qualifying routine inquiry. No generic browser or unrestricted agent tools are exposed to clients or to the reply model.

## Status and controls

Provide one Sales inbox view with per-conversation states: Waiting, Preparing reply, Draft for review, Replied, Human handling, Needs your attention and Send outcome unknown. Show the responsible role, last client message, last actual reply and next action. Do not label a draft as replied.

Provide Take over, Resume Sales, review/edit draft and send approval for draft mode. Server API controls must be authenticated; unauthenticated users see only a minimal health endpoint and the Meta verification endpoint. Public pages must never expose conversation lists or secrets.

An ambiguous outbound timeout is not retried automatically. Record the attempt and require reconciliation against the conversation before another send. A confirmed reply stores Meta message ID and UTC timestamp; display owner times in Asia/Manila. UI refresh or desktop restart must not resend a reply.

## Server and boundary requirements

- Verify Meta GET challenge using a distinct verify token; verify POST signatures over raw request bytes with the App Secret and constant-time comparison.
- Accept events only for the configured Logica Page; bound body size, batch size, queue and model output. Ignore read/delivery and echo events as new client work.
- Persist deduplication, conversation ownership and pending/attempt state before acknowledging or sending. Preserve restart recovery; fail closed if storage is unavailable. Do not log full client payloads, keys or authorization headers.
- Serialize model/send work per conversation. Use bounded provider timeouts; no blind retry of outbound writes. Keep model failures visible without losing the inquiry.
- Keep credentials server-side in a protected environment/configuration file outside the checkout. Do not paste keys into chat or place them in employee prompts, renderer state, Git or example files.
- Respect Meta's current response-window and access rules. Official overview and webhook prerequisites describe access differently; verify the actual configured app and an external-account test rather than promising that own-Page ownership removes all review requirements.
- Initial retention: client message content and drafts for 30 days; receipt/deduplication metadata for 90 days. Expired records must not reset a still-open human takeover. No historical inbox import in the first activation.
- Scope the first connection to Logica Facebook Page only. Instagram, WhatsApp, campaigns, unsolicited follow-ups and automatic payment/booking actions are separate scope.

## Verification and rollout

Tests must cover real HTTP challenge/signatures, wrong Page, malformed batches, duplicate and out-of-order events, restart recovery, manual response during generation/send eligibility, ambiguous send outcomes, missing/unapproved knowledge, response-window expiry and API authorization. Provider transports are injected for tests; test runs send no real messages and incur no model calls.

Inspect the concrete source diff with the required completion review before deployment. Prepare an isolated deployment package, environment checklist and reverse-proxy/DNS changes. The owner reviews these concrete changes before production activation. A signed webhook test and a specifically authorized tester conversation must demonstrate the real receive/draft/send/receipt/manual-takeover flow. Only then enable routine automatic replies. Keep the draft-mode rollback available.

## Official references

- https://developers.facebook.com/docs/messenger-platform/overview/
- https://developers.facebook.com/documentation/business-messaging/messenger-platform/webhooks
- https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages
- https://developers.facebook.com/docs/development/release/business-verification/
- https://ai.google.dev/gemini-api/docs/text-generation

## Review decision

The owner subsequently approved setup and confirmed the entire current scope.
Implementation uses GSD quick tracking. No commit or push is authorized. Later,
the owner created Logica Sales & Marketing app1193011863682218 and requested
Facebook/Instagram posting in that app as well. That publishing extension must
preserve platform selection, exact preview/approval and visible receipts; merely
selecting use cases does not establish working API publishing.
