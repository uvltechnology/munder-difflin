# Shared Gemini access

User approved using their Gemini API key for the office after asking whether all workers can access it. Primary workflow: GSD quick inline, using existing provider/secret mechanisms where available. Preserve the existing Claude login, employee identities, roles, tasks and sessions until a replacement Gemini connection is verified.

1. Check existing local Gemini installation, environment and the app's provider-key presence without printing or copying credentials into logs/chat. The existing encrypted Keys and secrets store has a Google Gemini backend mapped to GEMINI_API_KEY, available to running agents through the existing secret broker and to new agent processes at spawn.
2. Install the official Gemini CLI version 0.72.0 (npm registry confirms Node >=20; host Node 24) and verify its version/provider availability.
3. Open the existing Google Gemini key entry in Settings. If no key is stored, the owner must enter it in that masked local field and Save; do not request it in chat. Only after a usable key is available, verify a minimal Gemini request and enable Gemini for actual work through the existing provider controls.
4. Record actual results and remaining prerequisites; no source commit, push or deployment.

Discovery so far: no gemini command, no GEMINI_API_KEY or GOOGLE_API_KEY in process/user/machine environments, and no user .gemini folder. Existing God provider is Claude. Shared key support already exists; avoid adding a duplicate credentials system.
