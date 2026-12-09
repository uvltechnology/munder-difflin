# Gemini visibility in the usage menu

Owner saved a Gemini API key and expects Gemini in the menu. Root cause: the Usage limits list supports five other engines and never reads Google key presence.

Scoped inline GSD quick: add an explicitly labeled Gemini API connection row and a compact saved-key indicator. Read only the existing broker's boolean presence; distinguish key saved, not configured and unreadable status. Show how many current workers actually use Gemini and a direct CEO engine-settings link. Show no invented API validation, quota, percentage or plan.

Use the existing provider mark and key/settings navigation; do not change the five engines' limits calculations or perform an engine migration. Test actual component rendering, key-read failure/stale completion and navigation. Verify typecheck, focused suite, build and known-failure baseline. No commit/push/deploy.
