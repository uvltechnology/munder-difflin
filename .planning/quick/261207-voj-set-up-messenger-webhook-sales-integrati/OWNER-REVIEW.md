# Owner-approved Sales replies

Owner requested natural conversational Taglish and approved these exact revised
texts with "Oo, gamitin na" on2026-12-08. Saved catalog was compared byte-for-byte
and role-for-role before the protected approval API was called. They contain no
prices, discounts, promised completion times, payment or confirmed bookings.

1. Lockon, general service inquiry:
   Hi! Anong service ang hanap mo? Kailan mo sana kailangan?
2. Feldt, requirements before a quotation:
   Sure! Send mo yung details o sample na gusto mo, pati target date, para ma-check namin yung quote.
3. Mileina, booking inquiry, not a confirmation:
   Sige! Anong service at date ang gusto mong i-book? Check muna namin yung details at availability.

Knowledge approval is now persisted. Fresh Business Suite inspection again found
Business Agent Not responding, ordinary Auto reply/FAQ/Away off, comment-to-message
flows and lead reminder/identify-unanswered still on. No existing automation was
changed. The approved design retains external-reply takeover until Resume Sales;
recorded suiteCoordinated=true after the actual check. Automatic mode is still
draft because the owner has not yet sent the requested personal-account test.
Still need signed inbound, authorized reply receipt and takeover proof. Do not
use a real customer as an unsolicited test.

Gemini project decision resolved by the owner's latest continuation. Dedicated
Logica Sales key created in UVL Tech/pces-inc-391103, Tier2, stored only in the
protected server configuration. Existing keys unchanged. Actual Gemini
3.5 Flash-Lite connection and two internal selection calls passed;817 total tokens,
no messages sent. No API key should be pasted into chat.

Read-only Business Suite coordination check: current asset844378828769093 is
Logica/logica_technology. Meta Business Agent is not responding (Turn on agent
button); ordinary Auto reply, FAQ and Away are off. Three comment-to-message
flows (hm rent, Digital Invitation, hm), Lead reminder and Identify unanswered
messages are on. No settings changed. Current Sales policy treats any outside
reply as human handling until explicit Resume Sales, so it avoids double replies
but cannot silently take back a thread from another responder.
