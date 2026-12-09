# Approved Sales follow-up timing and discoverability

Primary workflow: existing Messenger Sales GSD quick, inline execution. No commit/push. User explicitly chose five minutes before the first AI answer and fifteen seconds for following messages, preserving human/bot takeover. User reported Lockon's empty queue and requested chat notifications/badges. Live evidence: the pricing inquiry moved to Feldt, state attention; Lockon correctly has zero assigned chats, but UI fails to explain the handoff and shows Feldt as read despite requiring an answer.

1. Add persisted first/follow-up timing policy, only using a confirmed service AI reply in the active conversation. Preserve human ownership, unknown-send and attachment holds. Reset after human resume or 24-hour inactivity; existing queues are not sped up retroactively.
2. Expose authorized per-role chat/attention/latest-inbound counts, show Sales inbox navigation and separate unread/needs-answer badges. Add deduplicated in-app notifications with an Open employee action, without marking a conversation read.
3. TDD timing/scope/navigation/notification behavior, full Sales suite and native checks, typechecks/build, independent completion review.
4. Activate exact server allowlist with private backup and supervised restart; preserve auto mode/data/pairing. Verify live Feldt pricing thread is discoverable; native UI exposes the proper badge/action. No test client send merely for timing verification.

5. Latest approved scope: Feldt uses fixed official website catalog for published pricing (server-only fetch/cache/validation); custom financial decisions remain review. Facebook/Instagram settings use server Meta account/permission status, separate from browser-only TikTok/YouTube. Desktop pairing stays read-only.

6. Owner requests website-first e-invitation answers for Lockon/Feldt, including package inclusions and saved common answers to avoid model token use. Compile deterministic FAQ replies from validated official catalog; persist only public facts/replies with 15-minute refresh, no customer data. General e-invitation generation gets current website guide, missing info goes to team. Retry an AI-only preparation hold retains confirmed follow-up timing; actual human/attachment resume remains first-wait.
