---
status: complete
---

# Gemini connection visible in the menu

Root cause: Usage limits only listed five other engines. Saving a Google key did not add a row or choose an employee's engine.

Added a Google Gemini connection row and compact saved-key indicator. The existing write-only broker supplies a presence boolean only; no credential value enters the component. The row separately shows configured Gemini worker count, unavailable quota percentage, and direct API key / CEO settings actions. Menu open and Check now refresh presence; obsolete requests cannot overwrite newer state. Existing five-engine meters remain unchanged.

Native verification: the running D: office displayed Gemini / API key saved in the top bar and Google Gemini / API key saved / 0 workers set to Gemini in its open menu. Saved-key presence is confirmed; no Gemini model response/API access validation is claimed. Key entry does not migrate engines. Owner interaction interrupted a later navigation click; it was not retried and no engine Apply/restart was performed.

Verification: 6 Gemini/limits tests and 32 combined activity/CEO/Gemini checks passed; red-green evidence retained. Web typecheck and final build passed. No node code changed since preceding node typecheck. Full suite: 996 tests, 885 passed, 100 failed, 11 skipped; same 100 baseline failure titles, zero new failures. Actual component test verifies saved-key display, configured-worker counting and selection/navigation-only handlers. No quota, successful authentication or worker progress is invented.

No commit, push, deployment, engine migration, secret extraction or employee task change. Later position-label request is a separate GSD fast display-only edit to AgentDetailPanel, verified independently.
